"""
preprocess.py — Data loading and text cleaning utilities for the Resume Analyzer ML pipeline.
"""

import re
import string
import pandas as pd
import nltk
from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer

# Download required NLTK data (only once)
for pkg in ['stopwords', 'wordnet', 'punkt', 'punkt_tab']:
    nltk.download(pkg, quiet=True)

STOP_WORDS = set(stopwords.words('english'))
LEMMATIZER = WordNetLemmatizer()


def load_dataset(csv_path: str) -> pd.DataFrame:
    """Load the resume dataset CSV and do basic validation."""
    df = pd.read_csv(csv_path)
    required = {'Resume_str', 'Category'}
    if not required.issubset(df.columns):
        raise ValueError(f"CSV must contain columns: {required}. Found: {set(df.columns)}")
    df = df.dropna(subset=['Resume_str', 'Category'])
    df['Category'] = df['Category'].str.strip()
    return df


def clean_text(text: str) -> str:
    """Clean a single resume text string."""
    if not isinstance(text, str):
        return ''
    # Remove URLs
    text = re.sub(r'http\S+|www\.\S+', '', text)
    # Remove email addresses
    text = re.sub(r'\S+@\S+\.\S+', '', text)
    # Remove phone numbers
    text = re.sub(r'[\+]?[\d\s\-\(\)]{7,15}', ' ', text)
    # Remove HTML tags
    text = re.sub(r'<[^>]+>', ' ', text)
    # Keep only letters and spaces
    text = re.sub(r'[^a-zA-Z\s]', ' ', text)
    # Collapse whitespace
    text = re.sub(r'\s+', ' ', text).strip().lower()
    return text


def tokenize_and_lemmatize(text: str) -> str:
    """Tokenize, remove stop words, and lemmatize."""
    tokens = text.split()
    tokens = [LEMMATIZER.lemmatize(t) for t in tokens if t not in STOP_WORDS and len(t) > 2]
    return ' '.join(tokens)


def preprocess_resume(raw_text: str) -> str:
    """Full preprocessing pipeline for a single resume string."""
    cleaned = clean_text(raw_text)
    processed = tokenize_and_lemmatize(cleaned)
    return processed


def preprocess_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """Apply preprocessing to the entire dataframe."""
    df = df.copy()
    df['cleaned_text'] = df['Resume_str'].apply(clean_text)
    df['processed_text'] = df['cleaned_text'].apply(tokenize_and_lemmatize)
    # Drop rows where processed text is too short
    df = df[df['processed_text'].str.split().str.len() >= 10]
    return df
