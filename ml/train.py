"""
train.py — Training script for the Resume Analyzer ML models.

Trains two model groups:
1. Category Classifier — TF-IDF + XGBoost multi-class to predict job category
2. Score Regressors  — XGBoost regressors for 4 scores (overall, ATS, formatting, impact)
   Labels are generated from handcrafted heuristics on the training data, then the models
   learn to generalize beyond the heuristics.

Supports three data sources:
  - Original Resume.csv
  - PDF-extracted resumes from dataset/data/data/
  - Synthetic big-company resumes (Google, Microsoft, Uber, Infosys, etc.)

Usage:
    python train.py --csv dataset/enhanced_resume_dataset.csv
    python train.py --build   # Build enhanced dataset first, then train
"""

import argparse
import os
import sys
import json
import numpy as np
import pandas as pd
import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import classification_report, accuracy_score, mean_absolute_error
from xgboost import XGBClassifier, XGBRegressor

from preprocess import load_dataset, preprocess_dataframe, preprocess_resume
from features import extract_handcrafted_features, features_to_array, FEATURE_NAMES

MODEL_DIR = os.path.join(os.path.dirname(__file__), 'models')
os.makedirs(MODEL_DIR, exist_ok=True)


# ── Helper: generate heuristic score labels ──────────────────────────

def generate_score_labels(raw_text: str) -> dict:
    """
    Rule-based scoring to bootstrap training labels.
    Uses enhanced features including company tier, career progression, readability, etc.
    """
    feats = extract_handcrafted_features(raw_text)

    # ATS Compatibility (0-100)
    ats = 0
    ats += min(feats['tech_keyword_count'] * 3.5, 35)        # up to 35 pts from tech keywords
    ats += min(feats['section_count'] * 4, 20)                # up to 20 pts from sections
    ats += 8 if feats['has_contact'] else 0
    ats += 5 if feats['has_education'] else 0
    ats += 5 if feats['has_experience'] else 0
    ats += 5 if feats['has_skills'] else 0
    ats += min(feats['action_verb_count'] * 2, 10)            # up to 10 pts
    ats += min(feats['skill_diversity'] * 2, 12)              # skill breadth bonus
    ats -= feats['red_flag_count'] * 3                        # penalty for red flags
    ats = max(0, min(int(ats), 100))

    # Formatting (0-100)
    fmt = 0
    fmt += min(feats['section_count'] * 7, 28)
    fmt += min(feats['bullet_count'] * 2.5, 20)
    page_est = feats['estimated_pages']
    if 0.8 <= page_est <= 2.2:
        fmt += 18
    elif page_est < 0.5:
        fmt += 3
    else:
        fmt += 8
    fmt += 8 if feats['has_contact'] and feats['has_phone'] else 0
    fmt += 8 if feats['has_linkedin'] else 0
    fmt += 5 if feats['has_summary'] else 0
    fmt += min(feats['readability_score'] / 15, 8)            # readability bonus
    fmt += 3 if feats['professional_email'] else 0
    fmt += 2 if feats['has_github'] else 0
    fmt -= feats['red_flag_count'] * 2
    fmt = max(0, min(int(fmt), 100))

    # Impact (0-100)
    imp = 0
    imp += min(feats['metric_count'] * 8, 30)
    imp += min(feats['action_verb_count'] * 2.5, 20)
    imp -= min(feats['weak_verb_count'] * 4, 12)
    imp += min(feats['soft_skill_count'] * 2.5, 12)
    imp += feats['education_level'] * 4                       # up to 16
    imp += 4 if feats['has_certifications'] else 0
    imp += min(feats['company_tier_score'], 10)               # company prestige
    imp += min(feats['career_progression_score'] * 1.5, 10)   # career growth
    imp += min(feats['quantification_score'] / 5, 8)          # quantified achievements
    imp -= feats['red_flag_count'] * 2
    imp = max(0, min(int(imp), 100))

    # Overall (weighted combination)
    overall = int(0.30 * ats + 0.20 * fmt + 0.35 * imp + 0.15 * min(feats['readability_score'], 100))
    overall = max(0, min(overall, 100))

    return {
        'overall_score': overall,
        'ats_score': ats,
        'formatting_score': fmt,
        'impact_score': imp,
    }


# ── Train Category Classifier ───────────────────────────────────────

def train_category_classifier(df: pd.DataFrame):
    print('\n====== Training Category Classifier ======')

    X_text = df['processed_text'].values
    y_raw = df['Category'].values

    # Encode labels
    le = LabelEncoder()
    y = le.fit_transform(y_raw)

    # TF-IDF
    tfidf = TfidfVectorizer(max_features=8000, ngram_range=(1, 2), sublinear_tf=True)
    X = tfidf.fit_transform(X_text)

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    clf = XGBClassifier(
        n_estimators=400,
        max_depth=7,
        learning_rate=0.08,
        subsample=0.8,
        colsample_bytree=0.8,
        min_child_weight=3,
        gamma=0.1,
        eval_metric='mlogloss',
        random_state=42,
        n_jobs=1,
    )
    clf.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)

    y_pred = clf.predict(X_test)
    acc = accuracy_score(y_test, y_pred)
    print(f'  Accuracy: {acc:.4f}')
    print(classification_report(y_test, y_pred, target_names=le.classes_, zero_division=0))

    # Save artifacts
    joblib.dump(clf, os.path.join(MODEL_DIR, 'category_classifier.pkl'))
    joblib.dump(tfidf, os.path.join(MODEL_DIR, 'tfidf_vectorizer.pkl'))
    joblib.dump(le, os.path.join(MODEL_DIR, 'label_encoder.pkl'))

    print('  [OK] Saved: category_classifier.pkl, tfidf_vectorizer.pkl, label_encoder.pkl')
    return acc


# ── Train Score Regressors ───────────────────────────────────────────

def train_score_regressors(df: pd.DataFrame):
    print('\n====== Training Score Regressors ======')

    # Generate heuristic labels
    print('  Generating score labels from heuristics...')
    score_labels = df['Resume_str'].apply(generate_score_labels)
    score_df = pd.DataFrame(score_labels.tolist())

    # Extract features
    print('  Extracting handcrafted features...')
    feat_dicts = df['Resume_str'].apply(extract_handcrafted_features)
    X = np.array([features_to_array(fd) for fd in feat_dicts])

    targets = ['overall_score', 'ats_score', 'formatting_score', 'impact_score']
    results = {}

    for target in targets:
        y = score_df[target].values
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

        reg = XGBRegressor(
            n_estimators=200,
            max_depth=5,
            learning_rate=0.1,
            subsample=0.8,
            colsample_bytree=0.8,
            random_state=42,
            n_jobs=1,
        )
        reg.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)

        y_pred = reg.predict(X_test)
        mae = mean_absolute_error(y_test, y_pred)
        results[target] = mae
        print(f'  {target}: MAE = {mae:.2f}')

        joblib.dump(reg, os.path.join(MODEL_DIR, f'{target}_regressor.pkl'))

    # Save feature names for later use
    joblib.dump(FEATURE_NAMES, os.path.join(MODEL_DIR, 'feature_names.pkl'))

    print('  [OK] Saved: 4 regressor models + feature_names.pkl')
    return results


# ── Feedback-based online learning ───────────────────────────────────

FEEDBACK_PATH = os.path.join(MODEL_DIR, 'feedback_data.json')


def save_feedback(raw_text: str, corrected_scores: dict, corrected_category: str = None):
    """Append a user-feedback record for future retraining."""
    entry = {
        'raw_text': raw_text[:8000],  # cap storage
        'corrected_scores': corrected_scores,
        'corrected_category': corrected_category,
    }
    data = []
    if os.path.exists(FEEDBACK_PATH):
        with open(FEEDBACK_PATH, 'r', encoding='utf-8') as f:
            data = json.load(f)
    data.append(entry)
    with open(FEEDBACK_PATH, 'w', encoding='utf-8') as f:
        json.dump(data, f)


def retrain_with_feedback(csv_path: str, min_feedback: int = 20):
    """
    Retrain models by combining the original dataset with accumulated feedback.
    Only triggers if at least `min_feedback` entries exist.
    """
    if not os.path.exists(FEEDBACK_PATH):
        print('No feedback data found. Skipping retrain.')
        return

    with open(FEEDBACK_PATH, 'r', encoding='utf-8') as f:
        feedback = json.load(f)

    if len(feedback) < min_feedback:
        print(f'Only {len(feedback)} feedback entries (need {min_feedback}). Skipping retrain.')
        return

    print(f'Retraining with {len(feedback)} feedback entries...')

    # Load original + feedback
    df = load_dataset(csv_path)
    df = preprocess_dataframe(df)

    # Append feedback as extra rows
    feedback_rows = []
    for fb in feedback:
        feedback_rows.append({
            'Resume_str': fb['raw_text'],
            'Category': fb.get('corrected_category', 'Unknown'),
            'cleaned_text': '',
            'processed_text': '',
        })

    fb_df = pd.DataFrame(feedback_rows)
    from preprocess import clean_text, tokenize_and_lemmatize
    fb_df['cleaned_text'] = fb_df['Resume_str'].apply(clean_text)
    fb_df['processed_text'] = fb_df['cleaned_text'].apply(tokenize_and_lemmatize)

    combined = pd.concat([df, fb_df], ignore_index=True)
    combined = combined[combined['processed_text'].str.split().str.len() >= 10]

    train_category_classifier(combined)
    train_score_regressors(combined)
    print('  [OK] Retrain complete.')


# ── Main ─────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description='Train Resume Analyzer ML models')
    parser.add_argument('--csv', type=str, default='dataset/enhanced_resume_dataset.csv',
                        help='Path to resume dataset CSV')
    parser.add_argument('--retrain', action='store_true',
                        help='Retrain with accumulated feedback data')
    parser.add_argument('--build', action='store_true',
                        help='Build enhanced dataset from all sources before training')
    args = parser.parse_args()

    if args.retrain:
        retrain_with_feedback(args.csv)
        return

    # Build enhanced dataset if requested or if it doesn't exist
    if args.build or not os.path.exists(args.csv):
        print('Building enhanced dataset...')
        try:
            from build_dataset import main as build_main
            build_main()
        except Exception as e:
            print(f'[WARN] Could not build enhanced dataset: {e}')
            # Fall back to original CSV
            alt_csv = 'dataset/Resume/Resume.csv'
            if os.path.exists(alt_csv):
                print(f'  Falling back to: {alt_csv}')
                args.csv = alt_csv
            else:
                print(f'Error: No dataset CSV found')
                sys.exit(1)

    csv_path = args.csv
    if not os.path.exists(csv_path):
        print(f'Error: CSV not found at {csv_path}')
        sys.exit(1)

    print(f'Loading dataset from: {csv_path}')
    df = load_dataset(csv_path)
    print(f'  Loaded {len(df)} resumes across {df["Category"].nunique()} categories')
    print(f'  Categories: {", ".join(sorted(df["Category"].unique()))}')

    print('\nPreprocessing...')
    df = preprocess_dataframe(df)
    print(f'  After preprocessing: {len(df)} resumes')

    # Train both model groups
    accuracy = train_category_classifier(df)
    mae_results = train_score_regressors(df)

    # Save training metadata
    metadata = {
        'dataset_size': len(df),
        'categories': sorted(df['Category'].unique().tolist()),
        'category_accuracy': float(accuracy),
        'score_mae': {k: float(v) for k, v in mae_results.items()},
        'feature_names': FEATURE_NAMES,
    }
    with open(os.path.join(MODEL_DIR, 'training_metadata.json'), 'w') as f:
        json.dump(metadata, f, indent=2)

    print('\n====== Training Complete ======')
    print(f'  Models saved to: {MODEL_DIR}/')
    print(f'  Category Accuracy: {accuracy:.4f}')
    for k, v in mae_results.items():
        print(f'  {k} MAE: {v:.2f}')


if __name__ == '__main__':
    main()
