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
import numpy as np
import joblib
from flask import Flask, request, jsonify
from flask_cors import CORS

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
        print('✓ All models loaded successfully')
    except Exception as e:
        print(f'⚠ Could not load models: {e}')
        print('  Run `python train.py` first to train the models.')


load_models()


# ── Helpers ──────────────────────────────────────────────────────────

def clamp(val, lo=0, hi=100):
    return max(lo, min(hi, int(round(val))))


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

    # ── Score prediction ──────────────────────────────────────────
    feats = extract_handcrafted_features(raw_text)
    feat_arr = features_to_array(feats).reshape(1, -1)

    overall = clamp(_models['overall_reg'].predict(feat_arr)[0])
    ats = clamp(_models['ats_reg'].predict(feat_arr)[0])
    formatting = clamp(_models['fmt_reg'].predict(feat_arr)[0])
    impact = clamp(_models['impact_reg'].predict(feat_arr)[0])

    # ── Section analysis (rule-based enhancement) ─────────────────
    lower = raw_text.lower()
    section_checks = ['Contact Info', 'Summary', 'Experience', 'Education', 'Skills', 'Projects']
    sections = []
    for name in section_checks:
        key = name.lower()
        present = key in lower or key.replace(' ', '') in lower
        if name == 'Contact Info':
            import re
            present = present or bool(re.search(r'\S+@\S+\.\S+', raw_text))
        score = clamp(ats * (0.9 + 0.2 * int(present)))
        status = 'pass' if score >= 75 else ('warning' if score >= 50 else 'fail')
        feedback_map = {
            'pass': f'{name} section is well-structured and comprehensive.',
            'warning': f'{name} could be improved — consider adding more detail.',
            'fail': f'{name} section appears missing or incomplete.',
        }
        sections.append({'name': name, 'score': score, 'status': status, 'feedback': feedback_map[status]})

    # ── Keywords ──────────────────────────────────────────────────
    found_kw = [kw for kw in TECH_KEYWORDS if kw in lower]
    missing_kw = [kw for kw in TECH_KEYWORDS if kw not in lower]
    # Only show top relevant missing keywords (not all)
    import random
    random.shuffle(missing_kw)
    missing_kw = missing_kw[:8]

    # ── Suggestions ───────────────────────────────────────────────
    suggestions = []
    weak_found = [v for v in WEAK_VERBS if v in lower]
    if weak_found:
        suggestions.append({'type': 'critical', 'text': f'Replace weak verbs ({", ".join(weak_found)}) with strong action verbs.'})
    if not feats['has_summary']:
        suggestions.append({'type': 'improvement', 'text': 'Add a professional summary tailored to your target position.'})
    if feats['tech_keyword_count'] < 5:
        suggestions.append({'type': 'critical', 'text': 'Include more relevant technical keywords to improve ATS ranking.'})
    if not feats['has_metrics']:
        suggestions.append({'type': 'critical', 'text': 'Add measurable outcomes and metrics to your bullet points.'})
    if feats['estimated_pages'] > 2.5:
        suggestions.append({'type': 'improvement', 'text': 'Consider condensing your resume to 1-2 pages.'})
    if not feats['has_certifications']:
        suggestions.append({'type': 'improvement', 'text': 'Add relevant certifications to strengthen your profile.'})
    if feats['bullet_count'] < 5:
        suggestions.append({'type': 'tip', 'text': 'Use bullet points for better readability and ATS parsing.'})
    if not feats['has_linkedin']:
        suggestions.append({'type': 'tip', 'text': 'Add your LinkedIn profile URL.'})
    # New suggestions from unique features
    if feats.get('skill_diversity', 0) < 3:
        suggestions.append({'type': 'improvement', 'text': 'Diversify your skill set — top resumes show breadth across languages, frameworks, cloud, and tools.'})
    if feats.get('quantification_score', 0) < 10:
        suggestions.append({'type': 'critical', 'text': 'Quantify your achievements — use percentages, dollar amounts, and user counts to demonstrate impact.'})
    if feats.get('readability_score', 0) < 30:
        suggestions.append({'type': 'improvement', 'text': 'Improve readability — use shorter sentences and simpler language for ATS and recruiter scanning.'})
    if not feats.get('has_github', 0):
        suggestions.append({'type': 'tip', 'text': 'Add your GitHub profile to showcase coding activity and open-source contributions.'})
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
        if len(raw_text.strip()) < 50:
            return jsonify({'error': 'Could not extract enough text from file'}), 400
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


# ── Run ──────────────────────────────────────────────────────────────

if __name__ == '__main__':
    port = int(os.environ.get('ML_PORT', 5001))
    app.run(host='0.0.0.0', port=port, debug=True)
