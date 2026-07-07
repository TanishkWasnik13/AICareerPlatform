"""
app.py — Flask API server for the Resume Analyzer ML models.

Endpoints:
  POST /predict        — Analyze a resume (text input) → scores + category
  POST /predict-file   — Analyze a resume (file upload) → scores + category
  POST /feedback       — Submit corrected scores/category for online learning
  GET  /health         — Health check
  POST /retrain        — Trigger retraining with accumulated feedback
"""

import os
import re
import json
import traceback
import base64
import time
import numpy as np
import joblib
from flask import Flask, request, jsonify
from flask_cors import CORS
import cv2

from preprocess import preprocess_resume
from features import (
    extract_handcrafted_features,
    features_to_array,
    FEATURE_NAMES,
    TECH_KEYWORDS,
    SOFT_SKILLS,
    ACTION_VERBS,
    WEAK_VERBS,
    SECTION_HEADERS,
    TIER1_COMPANIES,
    TIER2_COMPANIES,
    CAREER_LEVELS,
    RED_FLAG_PATTERNS,
)
from domain_keywords import (
    get_domain_keywords,
    get_domain_sections,
    get_domain_certifications,
    DOMAIN_KEYWORDS,
)
from train import save_feedback

app = Flask(__name__)
CORS(app)

MODEL_DIR = os.path.join(os.path.dirname(__file__), 'models')

# ── Load models at startup ───────────────────────────────────────────

_models = {}


def load_models():
    """Load all trained model artifacts."""
    global _models
    try:
        _models['classifier'] = joblib.load(os.path.join(MODEL_DIR, 'category_classifier.pkl'))
        _models['tfidf'] = joblib.load(os.path.join(MODEL_DIR, 'tfidf_vectorizer.pkl'))
        _models['label_encoder'] = joblib.load(os.path.join(MODEL_DIR, 'label_encoder.pkl'))
        _models['overall_reg'] = joblib.load(os.path.join(MODEL_DIR, 'overall_score_regressor.pkl'))
        _models['ats_reg'] = joblib.load(os.path.join(MODEL_DIR, 'ats_score_regressor.pkl'))
        _models['fmt_reg'] = joblib.load(os.path.join(MODEL_DIR, 'formatting_score_regressor.pkl'))
        _models['impact_reg'] = joblib.load(os.path.join(MODEL_DIR, 'impact_score_regressor.pkl'))
        print('[OK] All models loaded successfully')
    except Exception as e:
        print(f'[WARN] Could not load models: {e}')
        print('  Run `python train.py` first to train the models.')


load_models()


# ── Helpers ──────────────────────────────────────────────────────────

def clamp(val, lo=0, hi=100):
    return max(lo, min(hi, int(round(val))))


def is_usable_resume_text(text: str) -> bool:
    normalized = re.sub(r'\s+', ' ', str(text or '')).strip()
    if len(normalized) < 180:
        return False

    alpha_words = re.findall(r'[A-Za-z]{2,}', normalized)
    if len(alpha_words) < 35:
        return False

    printable = sum(1 for ch in normalized if ch.isprintable() or ch.isspace())
    return printable / max(len(normalized), 1) >= 0.85


def extract_text_from_upload(file_storage):
    """Extract text from an uploaded file (PDF, TXT, DOCX)."""
    filename = file_storage.filename.lower()
    raw_bytes = file_storage.read()

    if filename.endswith('.pdf'):
        import pdfplumber
        import io
        text_parts = []
        with pdfplumber.open(io.BytesIO(raw_bytes)) as pdf:
            for page in pdf.pages:
                t = page.extract_text()
                if t:
                    text_parts.append(t)
        return '\n'.join(text_parts)
    elif filename.endswith('.txt'):
        return raw_bytes.decode('utf-8', errors='ignore')
    else:
        # Basic DOCX / fallback
        return raw_bytes.decode('utf-8', errors='ignore')


def analyze_resume(raw_text: str) -> dict:
    """Run full ML analysis on raw resume text."""
    if not _models:
        raise RuntimeError('Models not loaded. Run `python train.py` first.')

    # ── Category prediction ───────────────────────────────────────
    processed = preprocess_resume(raw_text)
    tfidf_vec = _models['tfidf'].transform([processed])
    cat_idx = _models['classifier'].predict(tfidf_vec)[0]
    cat_probs = _models['classifier'].predict_proba(tfidf_vec)[0]
    category = _models['label_encoder'].inverse_transform([cat_idx])[0]

    # Top-3 categories
    top3_idx = np.argsort(cat_probs)[::-1][:3]
    top_categories = [
        {'category': _models['label_encoder'].inverse_transform([i])[0], 'confidence': round(float(cat_probs[i]) * 100, 1)}
        for i in top3_idx
    ]

    # ── Score prediction (domain-aware) ───────────────────────────
    feats = extract_handcrafted_features(raw_text, category=category)
    feat_arr = features_to_array(feats).reshape(1, -1)

    overall = clamp(_models['overall_reg'].predict(feat_arr)[0])
    ats = clamp(_models['ats_reg'].predict(feat_arr)[0])
    formatting = clamp(_models['fmt_reg'].predict(feat_arr)[0])
    impact = clamp(_models['impact_reg'].predict(feat_arr)[0])

    # ── Section analysis (domain-aware) ───────────────────────────
    lower = raw_text.lower()
    domain_section_list = get_domain_sections(category)
    sections = []
    for name in domain_section_list:
        key = name.lower()
        present = key in lower or key.replace(' ', '') in lower
        if name == 'Contact Info':
            import re
            present = present or bool(re.search(r'\S+@\S+\.\S+', raw_text))
        if name == 'Portfolio':
            present = present or any(w in lower for w in ['portfolio', 'personal website', 'behance', 'dribbble'])
        if name == 'Licenses':
            present = present or any(w in lower for w in ['license', 'licensed', 'licensure', 'registration'])
        score = clamp(ats * (0.9 + 0.2 * int(present)))
        status = 'pass' if score >= 75 else ('warning' if score >= 50 else 'fail')
        feedback_map = {
            'pass': f'{name} section is well-structured and comprehensive.',
            'warning': f'{name} could be improved — consider adding more detail.',
            'fail': f'{name} section appears missing or incomplete.',
        }
        sections.append({'name': name, 'score': score, 'status': status, 'feedback': feedback_map[status]})

    # ── Keywords (domain-aware) ───────────────────────────────────
    domain_kws = get_domain_keywords(category)
    found_kw = [kw for kw in domain_kws if kw in lower]
    missing_kw = [kw for kw in domain_kws if kw not in lower]
    # Only show top relevant missing keywords (not all)
    import random
    random.shuffle(missing_kw)
    missing_kw = missing_kw[:10]

    # ── Suggestions (domain-aware) ────────────────────────────────
    suggestions = []
    weak_found = [v for v in WEAK_VERBS if v in lower]
    if weak_found:
        suggestions.append({'type': 'critical', 'text': f'Replace weak verbs ({", ".join(weak_found)}) with strong action verbs.'})
    if not feats['has_summary']:
        suggestions.append({'type': 'improvement', 'text': 'Add a professional summary tailored to your target position.'})
    # Domain-aware keyword suggestion
    domain_kw_count = feats.get('domain_keyword_count', feats['tech_keyword_count'])
    if domain_kw_count < 5:
        suggestions.append({'type': 'critical', 'text': f'Include more {category.replace("-", " ").title()}-relevant keywords to improve ATS ranking.'})
    if not feats['has_metrics']:
        suggestions.append({'type': 'critical', 'text': 'Add measurable outcomes and metrics to your bullet points.'})
    if feats['estimated_pages'] > 2.5:
        suggestions.append({'type': 'improvement', 'text': 'Consider condensing your resume to 1-2 pages.'})
    if not feats['has_certifications']:
        domain_certs = get_domain_certifications(category)
        if domain_certs:
            cert_examples = ', '.join(domain_certs[:4]).upper()
            suggestions.append({'type': 'improvement', 'text': f'Add relevant certifications (e.g., {cert_examples}) to strengthen your profile.'})
        else:
            suggestions.append({'type': 'improvement', 'text': 'Add relevant certifications to strengthen your profile.'})
    if feats['bullet_count'] < 5:
        suggestions.append({'type': 'tip', 'text': 'Use bullet points for better readability and ATS parsing.'})
    if not feats['has_linkedin']:
        suggestions.append({'type': 'tip', 'text': 'Add your LinkedIn profile URL.'})
    # Domain-specific suggestions
    is_tech_domain = category in ('INFORMATION-TECHNOLOGY', 'ENGINEERING', 'DIGITAL-MEDIA', 'DESIGNER')
    if feats.get('skill_diversity', 0) < 3:
        suggestions.append({'type': 'improvement', 'text': f'Diversify your skill set — strong {category.replace("-", " ").title()} resumes show breadth across key competencies.'})
    if feats.get('quantification_score', 0) < 10:
        suggestions.append({'type': 'critical', 'text': 'Quantify your achievements — use percentages, dollar amounts, and user counts to demonstrate impact.'})
    if feats.get('readability_score', 0) < 30:
        suggestions.append({'type': 'improvement', 'text': 'Improve readability — use shorter sentences and simpler language for ATS and recruiter scanning.'})
    # GitHub only for tech domains
    if is_tech_domain and not feats.get('has_github', 0):
        suggestions.append({'type': 'tip', 'text': 'Add your GitHub profile to showcase coding activity and open-source contributions.'})
    # Domain-specific portfolio suggestions
    if category in ('DESIGNER', 'ARTS', 'APPAREL') and not feats.get('has_portfolio', 0):
        suggestions.append({'type': 'critical', 'text': 'Add a portfolio link (Behance, Dribbble, or personal website) — essential for your field.'})
    if feats.get('red_flag_count', 0) > 0:
        suggestions.append({'type': 'critical', 'text': 'Your resume contains outdated patterns — remove "references available upon request", weak objectives, and first-person narrative.'})
    if not feats.get('professional_email', 0) and feats.get('has_contact', 0):
        suggestions.append({'type': 'tip', 'text': 'Use a professional email domain (Gmail, Outlook) rather than Yahoo or AOL.'})
    # ── Company Tier Insights ─────────────────────────────────────
    company_insights = {
        'tier1Mentions': feats.get('tier1_company_count', 0),
        'tier2Mentions': feats.get('tier2_company_count', 0),
        'companyTierScore': round(feats.get('company_tier_score', 0), 1),
    }

    # ── Career Progression Insights ───────────────────────────────
    career_insights = {
        'maxLevel': feats.get('max_career_level', 0),
        'levelsFound': feats.get('career_levels_found', 0),
        'progressionScore': round(feats.get('career_progression_score', 0), 1),
        'yearsExperienceEst': feats.get('years_experience_est', 0),
        'statedYearsExp': feats.get('stated_years_exp', 0),
    }
    level_labels = {0: 'Not Detected', 1: 'Intern/Trainee', 2: 'Junior', 3: 'Mid-Level', 4: 'Senior', 5: 'Staff/Principal', 6: 'Manager', 7: 'Director/VP', 8: 'C-Level/Founder'}
    career_insights['levelLabel'] = level_labels.get(feats.get('max_career_level', 0), 'Unknown')

    # ── Red Flags ─────────────────────────────────────────────────
    red_flags = []
    for p in RED_FLAG_PATTERNS:
        if re.search(p, lower):
            flag_labels = {
                r'references\s*available': '"References available upon request" is outdated',
                r'objective\s*:\s*to': 'Weak objective statement — use a professional summary instead',
                r'hobbies|interests': 'Hobbies/Interests section may be filler — remove unless highly relevant',
                r'curriculum\s*vitae': 'CV format may not be optimal for ATS systems',
                r'I\s+am\s+a': 'First-person narrative style — use concise bullet points instead',
                r'proficient\s+in\s+microsoft': 'Listing basic office skills dates your resume',
            }
            for pattern_key, label in flag_labels.items():
                if re.search(pattern_key, p):
                    red_flags.append(label)
                    break

    return {
        'overallScore': overall,
        'atsCompatibility': ats,
        'formatting': formatting,
        'impact': impact,
        'category': category,
        'topCategories': top_categories,
        'sections': sections,
        'keywords': {'found': found_kw, 'missing': missing_kw},
        'suggestions': suggestions,
        'companyInsights': company_insights,
        'careerProgression': career_insights,
        'redFlags': red_flags,
        'featureDetails': {
            'wordCount': feats['word_count'],
            'sectionCount': feats['section_count'],
            'techKeywords': feats['tech_keyword_count'],
            'actionVerbs': feats['action_verb_count'],
            'metrics': feats['metric_count'],
            'estimatedPages': feats['estimated_pages'],
            'readabilityScore': round(feats.get('readability_score', 0), 1),
            'skillDiversity': feats.get('skill_diversity', 0),
            'quantificationScore': feats.get('quantification_score', 0),
            'redFlagCount': feats.get('red_flag_count', 0),
            'hasGithub': feats.get('has_github', 0),
            'hasPortfolio': feats.get('has_portfolio', 0),
            'professionalEmail': feats.get('professional_email', 0),
        },
    }


# ── API Routes ───────────────────────────────────────────────────────

@app.route('/health', methods=['GET'])
def health():
    has_models = bool(_models)
    return jsonify({'status': 'ok' if has_models else 'no_models', 'models_loaded': has_models})


@app.route('/predict', methods=['POST'])
def predict():
    """Analyze resume from raw text."""
    data = request.get_json()
    if not data or 'text' not in data:
        return jsonify({'error': 'Missing "text" field'}), 400

    raw_text = data['text']
    if not raw_text or len(raw_text.strip()) < 50:
        return jsonify({'error': 'Resume text too short'}), 400

    try:
        result = analyze_resume(raw_text)
        return jsonify({'success': True, **result})
    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


@app.route('/predict-file', methods=['POST'])
def predict_file():
    """Analyze resume from file upload."""
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'Empty filename'}), 400

    try:
        raw_text = extract_text_from_upload(file)
        if not is_usable_resume_text(raw_text):
            return jsonify({'error': 'Could not extract readable resume text. Please upload a clearer PDF or TXT file.'}), 400
        result = analyze_resume(raw_text)
        return jsonify({'success': True, **result})
    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


@app.route('/feedback', methods=['POST'])
def feedback():
    """Accept corrected scores/category for online learning."""
    data = request.get_json()
    if not data or 'text' not in data:
        return jsonify({'error': 'Missing "text" field'}), 400

    raw_text = data['text']
    corrected_scores = data.get('scores', {})
    corrected_category = data.get('category', None)

    save_feedback(raw_text, corrected_scores, corrected_category)
    return jsonify({'success': True, 'message': 'Feedback recorded'})


@app.route('/retrain', methods=['POST'])
def retrain():
    """Trigger retraining with feedback data."""
    try:
        from train import retrain_with_feedback
        csv_path = os.path.join(os.path.dirname(__file__), 'dataset', 'enhanced_resume_dataset.csv')
        retrain_with_feedback(csv_path, min_feedback=5)
        load_models()  # reload updated models
        return jsonify({'success': True, 'message': 'Retrain complete, models reloaded'})
    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500


# ── Whisper Speech-to-Text ────────────────────────────────────────────

_whisper_model = None

def load_whisper():
    """Load Whisper model at startup for speech-to-text."""
    global _whisper_model
    try:
        import whisper
        model_size = os.environ.get('WHISPER_MODEL', 'base')
        print(f'Loading Whisper model ({model_size})...')
        _whisper_model = whisper.load_model(model_size)
        print(f'[OK] Whisper model ({model_size}) loaded successfully')
    except Exception as e:
        print(f'[WARN] Could not load Whisper model: {e}')
        print('  Run `pip install openai-whisper torch` to install dependencies.')

load_whisper()


# ── Lightweight Proctoring (OpenCV) ──────────────────────────────────

_face_cascade = None
_face_alt_cascade = None
_profile_cascade = None
_eye_cascade = None
_smile_cascade = None
_proctor_sessions = {}

PROCTOR_WEIGHTS = {
    'face_absent': 2.0,
    'multiple_faces': 1.5,
    'movement': 1.0,
    'posture': 0.8,
}
PROCTOR_DECAY_PER_SECOND = 0.95
PROCTOR_STATUS_LEVELS = [
    (2.0, 'normal'),
    (5.0, 'warning'),
    (8.0, 'strong_warning'),
    (float('inf'), 'review_flag'),
]


def _proctor_status(score: float) -> str:
    for threshold, status in PROCTOR_STATUS_LEVELS:
        if score < threshold:
            return status
    return 'review_flag'


def _clamp_float(val, lo=0.0, hi=100.0):
    try:
        num = float(val)
    except Exception:
        num = lo
    return max(lo, min(hi, num))


def _load_cascade(filename):
    cascade = cv2.CascadeClassifier(cv2.data.haarcascades + filename)
    return None if cascade.empty() else cascade


def _load_proctor_models():
    global _face_cascade, _face_alt_cascade, _profile_cascade, _eye_cascade, _smile_cascade
    try:
        _face_cascade = _load_cascade('haarcascade_frontalface_default.xml')
        _face_alt_cascade = _load_cascade('haarcascade_frontalface_alt2.xml')
        _profile_cascade = _load_cascade('haarcascade_profileface.xml')
        _eye_cascade = _load_cascade('haarcascade_eye_tree_eyeglasses.xml')
        _smile_cascade = _load_cascade('haarcascade_smile.xml')
        if _face_cascade is None:
            print('[WARN] OpenCV face cascade failed to load')
        else:
            print('[OK] OpenCV face cascade loaded')
    except Exception as e:
        print(f'[WARN] Proctoring models load failed: {e}')


_load_proctor_models()


def _decode_frame(frame_data: str):
    if not frame_data:
        return None

    payload = frame_data
    if ',' in frame_data and frame_data.startswith('data:image'):
        payload = frame_data.split(',', 1)[1]

    raw = base64.b64decode(payload)
    arr = np.frombuffer(raw, dtype=np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    return frame


def _clamp_int(val, lo=0, hi=100):
    return int(max(lo, min(hi, round(float(val)))))


def _frame_quality(gray_frame):
    brightness = float(np.mean(gray_frame))
    contrast = float(np.std(gray_frame))
    blur = float(cv2.Laplacian(gray_frame, cv2.CV_64F).var())
    quality = (
        max(0.0, 100.0 - abs(brightness - 125.0) * 0.65) * 0.35 +
        min(100.0, contrast * 2.2) * 0.30 +
        min(100.0, blur / 2.5) * 0.35
    )
    return {
        'brightness': _clamp_int(brightness, 0, 255),
        'contrast': _clamp_int(contrast, 0, 100),
        'sharpness': _clamp_int(blur / 2.5),
        'overall': _clamp_int(quality),
    }


def _box_iou(a, b):
    ax, ay, aw, ah = [float(v) for v in a]
    bx, by, bw, bh = [float(v) for v in b]
    x1 = max(ax, bx)
    y1 = max(ay, by)
    x2 = min(ax + aw, bx + bw)
    y2 = min(ay + ah, by + bh)
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    union = (aw * ah) + (bw * bh) - inter
    return inter / union if union > 0 else 0.0


def _merge_face_boxes(boxes, iou_threshold=0.28):
    merged = []
    for box in sorted(boxes, key=lambda b: b[2] * b[3], reverse=True):
        if all(_box_iou(box, existing) < iou_threshold for existing in merged):
            merged.append(tuple(int(v) for v in box))
    return merged


def _detect_faces(gray_frame):
    h, w = gray_frame.shape[:2]
    min_side = max(28, int(min(w, h) * 0.12))
    max_side = max(min_side + 1, int(min(w, h) * 0.72))
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    equalized = clahe.apply(gray_frame)
    blurred = cv2.GaussianBlur(equalized, (3, 3), 0)

    candidates = []
    detector_configs = [
        (_face_cascade, blurred, 1.08, 4),
        (_face_alt_cascade, blurred, 1.07, 3),
        (_profile_cascade, blurred, 1.07, 3),
    ]

    for cascade, image, scale, neighbors in detector_configs:
        if cascade is None:
            continue
        detected = cascade.detectMultiScale(
            image,
            scaleFactor=scale,
            minNeighbors=neighbors,
            minSize=(min_side, min_side),
            maxSize=(max_side, max_side),
            flags=cv2.CASCADE_SCALE_IMAGE,
        )
        candidates.extend([tuple(int(v) for v in box) for box in detected])

    if _profile_cascade is not None:
        flipped = cv2.flip(blurred, 1)
        detected = _profile_cascade.detectMultiScale(
            flipped,
            scaleFactor=1.07,
            minNeighbors=3,
            minSize=(min_side, min_side),
            maxSize=(max_side, max_side),
            flags=cv2.CASCADE_SCALE_IMAGE,
        )
        for x, y, bw, bh in detected:
            candidates.append((int(w - x - bw), int(y), int(bw), int(bh)))

    return _merge_face_boxes(candidates)


def _estimate_eye_contact(face_box, width, height, gray_frame=None):
    x, y, w, h = face_box
    face_cx = x + (w / 2.0)
    face_cy = y + (h / 2.0)
    frame_cx = width / 2.0
    frame_cy = height / 2.0

    dist = ((face_cx - frame_cx) ** 2 + (face_cy - frame_cy) ** 2) ** 0.5
    max_dist = ((frame_cx ** 2 + frame_cy ** 2) ** 0.5) or 1.0
    normalized = dist / max_dist
    score = (1.0 - normalized) * 100

    if gray_frame is not None and _eye_cascade is not None:
        roi_top = gray_frame[y:y + max(1, int(h * 0.62)), x:x + w]
        eyes = _eye_cascade.detectMultiScale(
            roi_top,
            scaleFactor=1.08,
            minNeighbors=3,
            minSize=(max(10, int(w * 0.12)), max(8, int(h * 0.08))),
        )
        if len(eyes) >= 2:
            score = min(100, score + 12)
        elif len(eyes) == 1:
            score = min(100, score + 5)
        else:
            score = max(35, score - 8)

    return _clamp_int(score)


def _estimate_posture(face_box, width, height, movement_score):
    if face_box is None:
        return 0

    x, y, w, h = face_box
    face_cx = x + (w / 2.0)
    face_cy = y + (h / 2.0)
    center_x_score = 100 - min(100, abs(face_cx - (width / 2.0)) / max(width / 2.0, 1) * 100)
    center_y_score = 100 - min(100, abs(face_cy - (height * 0.45)) / max(height / 2.0, 1) * 100)
    face_area_ratio = (w * h) / max(width * height, 1)

    # Reasonable webcam framing usually keeps the head/shoulder face box in this range.
    if face_area_ratio < 0.035:
        size_score = max(25, face_area_ratio / 0.035 * 75)
    elif face_area_ratio > 0.28:
        size_score = max(25, 100 - ((face_area_ratio - 0.28) / 0.22 * 75))
    else:
        size_score = 100

    stability_score = max(0, 100 - movement_score)
    posture_score = (
        center_x_score * 0.28 +
        center_y_score * 0.22 +
        size_score * 0.30 +
        stability_score * 0.20
    )
    return _clamp_int(posture_score)


def _estimate_emotion(gray_frame, face_box):
    if _smile_cascade is None:
        return 'unknown'

    x, y, w, h = face_box
    roi = gray_frame[y:y + h, x:x + w]
    smiles = _smile_cascade.detectMultiScale(
        roi,
        scaleFactor=1.7,
        minNeighbors=20,
        minSize=(25, 25)
    )
    return 'positive' if len(smiles) > 0 else 'neutral'


@app.route('/proctor/analyze-frame', methods=['POST'])
def analyze_proctor_frame():
    if _face_cascade is None:
        return jsonify({'error': 'OpenCV face model unavailable'}), 503

    data = request.get_json(silent=True) or {}
    frame_data = data.get('frameData', '')
    session_key = data.get('sessionKey', 'default')

    if not frame_data:
        return jsonify({'error': 'Missing frameData'}), 400

    try:
        frame = _decode_frame(frame_data)
        if frame is None:
            return jsonify({'error': 'Invalid image frame'}), 400

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        h, w = gray.shape[:2]

        prev_state = _proctor_sessions.get(session_key)
        now = time.time()
        movement_score = 0
        suspicion_score = float(prev_state.get('suspicion_score', 0.0)) if prev_state else 0.0
        last_seen = float(prev_state.get('last_seen', now)) if prev_state else now
        elapsed = max(0.0, now - last_seen)
        frame_quality = _frame_quality(gray)

        suspicion_score *= (PROCTOR_DECAY_PER_SECOND ** elapsed)
        if prev_state is not None:
            prev_motion_gray = prev_state.get('motion_gray')
            motion_gray = cv2.resize(gray, (160, 120), interpolation=cv2.INTER_AREA)
            motion_gray = cv2.GaussianBlur(motion_gray, (7, 7), 0)
            if prev_motion_gray is not None and prev_motion_gray.shape == motion_gray.shape:
                diff = cv2.absdiff(motion_gray, prev_motion_gray)
                mean_diff = float(np.mean(diff))
                movement_score = _clamp_int((mean_diff / 34.0) * 100)
        else:
            motion_gray = cv2.resize(gray, (160, 120), interpolation=cv2.INTER_AREA)
            motion_gray = cv2.GaussianBlur(motion_gray, (7, 7), 0)

        faces = _detect_faces(gray)
        raw_face_count = len(faces)

        primary_face = None
        tracking_state = 'detected' if raw_face_count > 0 else 'searching'
        if raw_face_count > 0:
            primary_face = max(faces, key=lambda b: b[2] * b[3])
        elif prev_state is not None:
            prev_face = prev_state.get('primary_face')
            face_last_detected_at = float(prev_state.get('face_last_detected_at', 0.0))
            if prev_face is not None and now - face_last_detected_at <= 1.6:
                primary_face = tuple(int(v) for v in prev_face)
                tracking_state = 'recent'

        face_count = raw_face_count if raw_face_count > 0 else (1 if tracking_state == 'recent' else 0)
        face_presence = primary_face is not None

        eye_contact_score = 0
        emotion = 'unknown'
        if primary_face is not None:
            eye_contact_score = _estimate_eye_contact(primary_face, w, h, gray)
            emotion = _estimate_emotion(gray, primary_face) if tracking_state == 'detected' else 'unknown'

        posture_score = 0
        if primary_face is not None:
            posture_score = _estimate_posture(primary_face, w, h, movement_score)

        face_absent_seconds = float(prev_state.get('face_absent_seconds', 0.0)) if prev_state else 0.0
        if not face_presence:
            face_absent_seconds += elapsed or 0.0
        else:
            face_absent_seconds = 0.0

        posture_bad_seconds = float(prev_state.get('posture_bad_seconds', 0.0)) if prev_state else 0.0
        if face_presence and posture_score < 42:
            posture_bad_seconds += elapsed or 0.0
        else:
            posture_bad_seconds = 0.0

        if face_absent_seconds >= 2.5:
            suspicion_score += PROCTOR_WEIGHTS['face_absent'] * min(face_absent_seconds / 4.0, 2.0)

        if face_count > 1:
            suspicion_score += PROCTOR_WEIGHTS['multiple_faces']

        if movement_score > 92:
            suspicion_score += PROCTOR_WEIGHTS['movement'] * min((movement_score - 92) / 8.0, 2.0)

        if posture_bad_seconds >= 4.0:
            suspicion_score += PROCTOR_WEIGHTS['posture'] * min(posture_bad_seconds / 6.0, 2.0)

        _proctor_sessions[session_key] = {
            'motion_gray': motion_gray,
            'last_seen': now,
            'suspicion_score': suspicion_score,
            'face_absent_seconds': face_absent_seconds,
            'posture_bad_seconds': posture_bad_seconds,
            'primary_face': primary_face,
            'face_last_detected_at': now if raw_face_count > 0 else (
                float(prev_state.get('face_last_detected_at', 0.0)) if prev_state else 0.0
            ),
        }

        # Lightweight cleanup to avoid unbounded session growth
        if len(_proctor_sessions) > 500:
            for k in list(_proctor_sessions.keys())[:200]:
                _proctor_sessions.pop(k, None)

        suspicious_reasons = []
        if face_absent_seconds >= 2.5:
            suspicious_reasons.append('no_face_detected')
        elif raw_face_count > 1:
            suspicious_reasons.append('multiple_faces_detected')

        if movement_score > 92:
            suspicious_reasons.append('high_movement')

        if posture_bad_seconds >= 4.0:
            suspicious_reasons.append('poor_posture_or_camera_alignment')

        if frame_quality['overall'] < 28 and not face_presence:
            suspicious_reasons.append('poor_lighting_or_blurry_frame')

        integrity_score = _clamp_float(100.0 - (suspicion_score * 10.0))
        status = _proctor_status(suspicion_score)

        return jsonify({
            'success': True,
            'signals': {
                'faceCount': int(face_count),
                'facePresence': bool(face_presence),
                'rawFaceCount': int(raw_face_count),
                'trackingState': tracking_state,
                'eyeContactScore': int(eye_contact_score),
                'movementScore': int(movement_score),
                'postureScore': int(posture_score),
                'emotion': emotion,
                'frameQuality': frame_quality,
            },
            'suspiciousReasons': suspicious_reasons,
            'proctoring': {
                'suspicionScore': round(float(suspicion_score), 2),
                'integrityScore': int(round(integrity_score)),
                'status': status,
            },
        })
    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': f'Proctoring analysis failed: {str(e)}'}), 500


@app.route('/transcribe', methods=['POST'])
def transcribe():
    """Transcribe audio file using Whisper."""
    if _whisper_model is None:
        return jsonify({'error': 'Whisper model not loaded'}), 503

    if 'audio' not in request.files:
        return jsonify({'error': 'No audio file uploaded'}), 400

    audio_file = request.files['audio']
    if audio_file.filename == '':
        return jsonify({'error': 'Empty filename'}), 400

    # Save to a temp file for Whisper processing
    import tempfile
    tmp_path = None
    try:
        suffix = os.path.splitext(audio_file.filename)[1] or '.wav'
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp_path = tmp.name
            audio_file.save(tmp_path)

        # Transcribe with Whisper
        result = _whisper_model.transcribe(
            tmp_path,
            language='en',
            fp16=False,  # Use fp32 for CPU compatibility
        )

        transcription = result.get('text', '').strip()

        # Get segment-level details for richer analysis
        segments = []
        for seg in result.get('segments', []):
            segments.append({
                'start': round(seg['start'], 2),
                'end': round(seg['end'], 2),
                'text': seg['text'].strip(),
            })

        return jsonify({
            'success': True,
            'transcription': transcription,
            'segments': segments,
            'language': result.get('language', 'en'),
        })

    except Exception as e:
        traceback.print_exc()
        return jsonify({'error': f'Transcription failed: {str(e)}'}), 500
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except:
                pass


# ── Run ──────────────────────────────────────────────────────────────

if __name__ == '__main__':
    port = int(os.environ.get('ML_PORT', 5001))
    app.run(host='0.0.0.0', port=port, debug=True)
