"""
features.py — Feature extraction for resume analysis.

Extracts two types of features:
1. TF-IDF text features (for category classification)
2. Handcrafted numeric features (for scoring: ATS, formatting, impact)

Unique features that make this analyzer stand out:
- Company tier detection (FAANG/MAANG, Fortune 500, Big Tech, Service Companies)
- Career progression scoring (intern → junior → mid → senior → lead → director → VP → CXO)
- Resume readability analysis (Flesch-Kincaid inspired)
- Industry keyword density analysis
- Red flags and gap detection
- Quantification quality score
- Skill diversity index
"""

import re
import numpy as np

from domain_keywords import (
    get_domain_keywords,
    get_domain_sections,
    get_domain_certifications,
    get_domain_skill_categories,
    DOMAIN_KEYWORDS,
)

# ── Keyword banks ──────────────────────────────────────────────────────

TECH_KEYWORDS = [
    'python', 'java', 'javascript', 'typescript', 'c++', 'c#', 'ruby', 'go', 'rust', 'swift',
    'react', 'angular', 'vue', 'node.js', 'express', 'django', 'flask', 'spring', 'next.js',
    'html', 'css', 'sql', 'nosql', 'mongodb', 'postgresql', 'mysql', 'redis', 'elasticsearch',
    'docker', 'kubernetes', 'aws', 'azure', 'gcp', 'terraform', 'jenkins', 'ci/cd', 'git',
    'rest', 'graphql', 'microservices', 'agile', 'scrum', 'machine learning', 'deep learning',
    'tensorflow', 'pytorch', 'linux', 'api', 'devops', 'data science', 'tableau', 'power bi',
    'kafka', 'spark', 'hadoop', 'airflow', 'snowflake', 'databricks', 'bigquery',
    'react native', 'flutter', 'unity', 'figma', 'sass', 'webpack', 'vite',
]

SOFT_SKILLS = [
    'leadership', 'communication', 'teamwork', 'collaboration', 'problem solving',
    'critical thinking', 'time management', 'adaptability', 'creativity', 'mentoring',
    'negotiation', 'presentation', 'strategic', 'analytical', 'decision making',
]

ACTION_VERBS = [
    'led', 'developed', 'built', 'designed', 'implemented', 'architected', 'optimized',
    'created', 'launched', 'managed', 'reduced', 'increased', 'improved', 'delivered',
    'integrated', 'deployed', 'automated', 'analyzed', 'spearheaded', 'orchestrated',
    'streamlined', 'pioneered', 'transformed', 'mentored', 'established', 'accelerated',
    'engineered', 'scaled', 'drove', 'revolutionized',
]

WEAK_VERBS = [
    'helped', 'worked on', 'assisted', 'responsible for', 'participated',
    'was involved', 'helped with', 'supported',
]

SECTION_HEADERS = [
    'education', 'experience', 'work experience', 'skills', 'projects',
    'summary', 'objective', 'certifications', 'certificates', 'awards',
    'publications', 'references', 'languages', 'interests', 'hobbies',
    'professional summary', 'career objective', 'technical skills',
    'achievements', 'volunteer', 'training', 'contact',
]

DEGREE_PATTERNS = [
    r'\b(bachelor|b\.?s\.?|b\.?a\.?|b\.?e\.?|b\.?tech)\b',
    r'\b(master|m\.?s\.?|m\.?a\.?|m\.?e\.?|m\.?tech|mba)\b',
    r'\b(ph\.?d|doctorate|postdoc)\b',
    r'\b(diploma|associate|certificate)\b',
]

METRIC_PATTERNS = [
    r'\d+\s*%',           # percentages
    r'\$[\d,]+',          # dollar amounts
    r'\d+\s*(users|customers|clients|projects|team|members|employees)',
    r'\d+x\b',            # multipliers
    r'\d+\s*(million|billion|thousand)',
]

# ── Company tier classification ────────────────────────────────────────

TIER1_COMPANIES = [
    'google', 'microsoft', 'amazon', 'apple', 'meta', 'facebook', 'netflix', 'uber',
    'airbnb', 'stripe', 'palantir', 'snowflake', 'databricks', 'openai', 'nvidia',
    'tesla', 'spacex', 'bloomberg', 'two sigma', 'citadel', 'jane street',
    'bytedance', 'tiktok', 'linkedin', 'twitter', 'x corp', 'salesforce', 'adobe',
    'vmware', 'oracle', 'ibm', 'intel', 'qualcomm', 'samsung', 'sony',
]

TIER2_COMPANIES = [
    'infosys', 'wipro', 'tcs', 'cognizant', 'hcl', 'tech mahindra', 'capgemini',
    'accenture', 'deloitte', 'pwc', 'ey', 'kpmg', 'mckinsey', 'bcg', 'bain',
    'jp morgan', 'goldman sachs', 'morgan stanley', 'bank of america', 'citibank',
    'wells fargo', 'barclays', 'hsbc', 'deutsche bank', 'credit suisse', 'ubs',
    'walmart', 'target', 'costco', 'home depot', 'ge', 'siemens', 'cisco',
    'shopify', 'atlassian', 'twilio', 'datadog', 'confluent', 'hashicorp',
    'paypal', 'square', 'block', 'robinhood', 'coinbase', 'plaid',
]

# ── Career progression levels ─────────────────────────────────────────

CAREER_LEVELS = {
    # level: (score, [title patterns])
    1: ['intern', 'trainee', 'apprentice', 'fresher'],
    2: ['junior', 'associate', 'analyst', 'assistant', 'entry level', 'sde i', 'engineer i', 'sde1'],
    3: ['mid', 'developer', 'engineer', 'consultant', 'specialist', 'sde ii', 'sde2', 'engineer ii'],
    4: ['senior', 'sr\.', 'lead', 'sr ', 'sde iii', 'sde3', 'engineer iii', 'technology lead'],
    5: ['staff', 'principal', 'architect', 'fellow', 'distinguished'],
    6: ['manager', 'engineering manager', 'delivery manager', 'program manager'],
    7: ['director', 'head of', 'vp', 'vice president', 'senior director'],
    8: ['cto', 'ceo', 'coo', 'cfo', 'cio', 'c-level', 'chief', 'founder', 'co-founder'],
}

# ── Red flag patterns ──────────────────────────────────────────────────

RED_FLAG_PATTERNS = [
    r'references\s*available\s*upon\s*request',     # outdated practice
    r'objective\s*:\s*to\s*(get|find|obtain|seek)',  # weak objective
    r'\b(hobbies|interests)\s*:',                     # usually filler
    r'curriculum\s*vitae',                            # format concern
    r'I\s+am\s+a\s+',                                # first person narrative
    r'proficient\s+in\s+microsoft\s+(word|office)',   # dated skill listing
]


def extract_handcrafted_features(raw_text: str, category: str = None) -> dict:
    """
    Extract handcrafted features from raw resume text.
    These drive the ATS / formatting / impact scores.
    
    Args:
        raw_text: The raw resume text.
        category: Optional predicted job category (e.g., 'FINANCE', 'HEALTHCARE').
                  When provided, domain-specific keywords are used for matching.
    """
    text = raw_text if isinstance(raw_text, str) else ''
    lower = text.lower()
    words = lower.split()
    word_count = len(words)
    lines = text.split('\n')
    line_count = len(lines)

    features = {}

    # ── Length features ────────────────────────────────────────────
    features['word_count'] = word_count
    features['char_count'] = len(text)
    features['line_count'] = line_count
    features['avg_word_length'] = np.mean([len(w) for w in words]) if words else 0
    features['sentence_count'] = len(re.findall(r'[.!?]+', text))

    # ── Section features ──────────────────────────────────────────
    sections_found = [s for s in SECTION_HEADERS if s in lower]
    features['section_count'] = len(sections_found)
    features['has_education'] = int('education' in lower)
    features['has_experience'] = int(any(w in lower for w in ['experience', 'work experience', 'employment']))
    features['has_skills'] = int('skills' in lower or 'technical skills' in lower)
    features['has_summary'] = int(any(w in lower for w in ['summary', 'objective', 'profile', 'career objective']))
    features['has_projects'] = int('projects' in lower or 'project' in lower)
    features['has_certifications'] = int(any(w in lower for w in ['certification', 'certificate', 'certified']))
    features['has_contact'] = int(bool(re.search(r'\S+@\S+\.\S+', text)))
    features['has_phone'] = int(bool(re.search(r'[\+]?[\d\s\-\(\)]{10,15}', text)))
    features['has_linkedin'] = int('linkedin' in lower)

    # ── Keyword features ──────────────────────────────────────────
    tech_found = [kw for kw in TECH_KEYWORDS if kw in lower]
    features['tech_keyword_count'] = len(tech_found)
    features['tech_keyword_ratio'] = len(tech_found) / len(TECH_KEYWORDS)
    soft_found = [kw for kw in SOFT_SKILLS if kw in lower]
    features['soft_skill_count'] = len(soft_found)

    # ── Domain-specific keyword features ──────────────────────────
    if category:
        domain_kws = get_domain_keywords(category)
    else:
        domain_kws = TECH_KEYWORDS  # fallback to tech for backwards compat
    domain_found = [kw for kw in domain_kws if kw in lower]
    features['domain_keyword_count'] = len(domain_found)
    features['domain_keyword_ratio'] = len(domain_found) / max(len(domain_kws), 1)

    # ── Action verb features ──────────────────────────────────────
    action_count = sum(1 for v in ACTION_VERBS if v in lower)
    weak_count = sum(1 for v in WEAK_VERBS if v in lower)
    features['action_verb_count'] = action_count
    features['weak_verb_count'] = weak_count
    features['action_to_weak_ratio'] = action_count / max(weak_count, 1)

    # ── Metrics / quantification ──────────────────────────────────
    metric_count = sum(len(re.findall(p, lower)) for p in METRIC_PATTERNS)
    features['metric_count'] = metric_count
    features['has_metrics'] = int(metric_count > 0)

    # ── Education level ───────────────────────────────────────────
    edu_level = 0
    for i, pattern in enumerate(DEGREE_PATTERNS):
        if re.search(pattern, lower):
            edu_level = max(edu_level, i + 1)
    features['education_level'] = edu_level

    # ── Formatting quality signals ────────────────────────────────
    features['bullet_count'] = text.count('•') + text.count('●') + text.count('■') + len(re.findall(r'^\s*[-–—]\s', text, re.MULTILINE))
    features['uppercase_ratio'] = sum(1 for c in text if c.isupper()) / max(len(text), 1)
    features['digit_ratio'] = sum(1 for c in text if c.isdigit()) / max(len(text), 1)
    features['special_char_ratio'] = sum(1 for c in text if not c.isalnum() and not c.isspace()) / max(len(text), 1)

    # ── Page estimate (assuming ~500 words per page) ──────────────
    features['estimated_pages'] = round(word_count / 500, 1) if word_count else 0

    # ── Unique word ratio (vocabulary richness) ───────────────────
    features['unique_word_ratio'] = len(set(words)) / max(word_count, 1)

    # ══════════════════════════════════════════════════════════════
    # ── UNIQUE FEATURES (differentiators) ─────────────────────────
    # ══════════════════════════════════════════════════════════════

    # ── Company Tier Score ────────────────────────────────────────
    # Detects mentions of top-tier companies (FAANG, Fortune 500, etc.)
    tier1_count = sum(1 for c in TIER1_COMPANIES if c in lower)
    tier2_count = sum(1 for c in TIER2_COMPANIES if c in lower)
    features['tier1_company_count'] = tier1_count
    features['tier2_company_count'] = tier2_count
    features['company_tier_score'] = min(tier1_count * 3 + tier2_count * 1.5, 15)

    # ── Career Progression Score ──────────────────────────────────
    # Detects seniority level from titles mentioned
    max_career_level = 0
    career_levels_found = 0
    for level, patterns in CAREER_LEVELS.items():
        for pattern in patterns:
            if pattern in lower:
                max_career_level = max(max_career_level, level)
                career_levels_found += 1
                break
    features['max_career_level'] = max_career_level
    features['career_levels_found'] = career_levels_found
    features['career_progression_score'] = min(max_career_level + career_levels_found * 0.5, 10)

    # ── Readability Score (simplified Flesch-Kincaid) ─────────────
    # Higher = easier to read. Ideal resume: 40-60 range
    syllable_count = 0
    for w in words:
        syllable_count += max(1, len(re.findall(r'[aeiouy]+', w.lower())))
    sentences_approx = max(features['sentence_count'], 1)
    if word_count > 0:
        fk_grade = 0.39 * (word_count / sentences_approx) + 11.8 * (syllable_count / word_count) - 15.59
        features['readability_score'] = max(0, min(100, 100 - fk_grade * 3))
    else:
        features['readability_score'] = 0

    # ── Quantification Quality Score ──────────────────────────────
    # Measures how well achievements are quantified
    pct_mentions = len(re.findall(r'\d+\s*%', lower))
    dollar_mentions = len(re.findall(r'\$[\d,]+', lower))
    numeric_achievements = len(re.findall(r'\d+\s*(users|customers|projects|clients|revenue|growth|increase|decrease|reduction|improvement)', lower))
    multiplier_mentions = len(re.findall(r'\d+x\b', lower))
    total_quant = pct_mentions + dollar_mentions + numeric_achievements + multiplier_mentions
    features['quantification_score'] = min(total_quant * 5, 50)
    features['pct_mentions'] = pct_mentions
    features['dollar_mentions'] = dollar_mentions

    # ── Skill Diversity Index ─────────────────────────────────────
    # Measures breadth across different skill categories (domain-aware)
    skill_cats = get_domain_skill_categories(category) if category else None
    if skill_cats:
        diversity = 0
        for cat_name, cat_keywords in skill_cats.items():
            if any(k in lower for k in cat_keywords):
                diversity += 1
        features['skill_diversity'] = diversity
    else:
        # Legacy IT-specific diversity (backwards compat)
        has_programming = int(any(k in lower for k in ['python', 'java', 'javascript', 'c++', 'c#', 'go', 'rust', 'ruby', 'swift', 'typescript']))
        has_framework = int(any(k in lower for k in ['react', 'angular', 'vue', 'django', 'flask', 'spring', 'express', 'next.js']))
        has_database = int(any(k in lower for k in ['sql', 'mongodb', 'postgresql', 'mysql', 'redis', 'dynamodb', 'cassandra']))
        has_cloud = int(any(k in lower for k in ['aws', 'azure', 'gcp', 'cloud', 'lambda', 'ec2', 's3']))
        has_devops = int(any(k in lower for k in ['docker', 'kubernetes', 'ci/cd', 'jenkins', 'terraform', 'ansible']))
        has_data = int(any(k in lower for k in ['data science', 'machine learning', 'deep learning', 'analytics', 'big data', 'spark', 'hadoop']))
        has_tools = int(any(k in lower for k in ['git', 'jira', 'confluence', 'slack', 'figma', 'postman']))
        features['skill_diversity'] = has_programming + has_framework + has_database + has_cloud + has_devops + has_data + has_tools

    # ── Red Flags Count ───────────────────────────────────────────
    red_flags = sum(1 for p in RED_FLAG_PATTERNS if re.search(p, lower))
    features['red_flag_count'] = red_flags

    # ── GitHub/Portfolio presence ──────────────────────────────────
    features['has_github'] = int('github.com' in lower or 'github' in lower)
    features['has_portfolio'] = int(any(w in lower for w in ['portfolio', 'personal website', 'personal site', 'blog']))

    # ── Years of Experience Estimate ──────────────────────────────
    year_matches = re.findall(r'(20[0-2]\d|19[89]\d)', text)
    if len(year_matches) >= 2:
        years = sorted(set(int(y) for y in year_matches))
        features['years_experience_est'] = min(years[-1] - years[0], 30)
    else:
        features['years_experience_est'] = 0

    # Explicit mentions like "5+ years"
    exp_match = re.findall(r'(\d+)\+?\s*years?\s*(of\s*)?(experience|exp)', lower)
    if exp_match:
        features['stated_years_exp'] = max(int(m[0]) for m in exp_match)
    else:
        features['stated_years_exp'] = 0

    # ── Verb tense consistency ────────────────────────────────────
    # Past tense verbs (for previous roles) vs present tense
    past_tense = len(re.findall(r'\b\w+ed\b', lower))
    present_tense = len(re.findall(r'\b\w+ing\b', lower))
    features['verb_tense_ratio'] = past_tense / max(present_tense, 1)

    # ── Email professionalism ─────────────────────────────────────
    email_match = re.search(r'[\w.+-]+@([\w-]+\.[\w.]+)', text)
    if email_match:
        domain = email_match.group(1).lower()
        features['professional_email'] = int(domain not in ['yahoo.com', 'hotmail.com', 'aol.com', 'ymail.com'])
    else:
        features['professional_email'] = 0

    # ══════════════════════════════════════════════════════════════
    # ── NEW FEATURES (Phase 2: Performance Enhancement) ───────────
    # ══════════════════════════════════════════════════════════════

    # ── Education-based features ──────────────────────────────────
    features['has_mba'] = int(bool(re.search(r'\bmba\b|\bm\.b\.a\b', lower)))
    features['has_cpa'] = int(bool(re.search(r'\bcpa\b|\bcertified public accountant\b', lower)))
    features['has_phd'] = int(bool(re.search(r'\bph\.?d\b|\bdoctorate\b', lower)))
    features['degree_count'] = sum(1 for pattern in DEGREE_PATTERNS if re.search(pattern, lower))
    
    # University tier scoring
    top_universities = [
        'stanford', 'mit', 'harvard', 'berkeley', 'cmu', 'caltech', 'yale', 'princeton',
        'oxford', 'cambridge', 'imperial', 'eth zurich', 'iit bombay', 'iit delhi',
        'iit kanpur', 'delhi university', 'iisc', 'bits pilani'
    ]
    features['top_university_mention'] = int(any(uni in lower for uni in top_universities))
    features['university_count'] = sum(1 for uni in top_universities if uni in lower)

    # ── Experience timeline features ──────────────────────────────
    # Career progression: Compare seniority levels mentioned
    # If resume shows intern → junior → senior → lead, high progression score
    career_progression_text = []
    for level, patterns in CAREER_LEVELS.items():
        for pattern in patterns:
            if pattern in lower:
                career_progression_text.append((level, pattern))
    if career_progression_text:
        levels = sorted(set(item[0] for item in career_progression_text))
        features['career_progression_score_v2'] = (levels[-1] - levels[0]) if len(levels) > 1 else 0
    else:
        features['career_progression_score_v2'] = 0

    # Employment stability: Count job-related keywords (positions, companies)
    job_count = len(re.findall(r'\b(engineer|developer|manager|analyst|consultant|architect|lead|director|specialist)(?:\s+at|\s+–|:|,)', lower))
    features['job_count_estimate'] = min(job_count, 10)
    
    # Job duration patterns: If mentions of "X years at company" or date ranges
    duration_matches = re.findall(r'(\d+)\s*(?:year|yr)s?(?:\s+at|\s+[-–|to]|,)', lower)
    if duration_matches:
        features['avg_job_tenure'] = np.mean([int(m) for m in duration_matches])
    else:
        features['avg_job_tenure'] = 0

    # ── Industry-specific signal ──────────────────────────────────
    # Company prestige tracking
    fortune500_count = tier1_count + tier2_count  # Already calculated above
    features['company_prestige_score'] = min(fortune500_count * 2, 20)
    
    # Industry keyword depth: Not just presence, but breadth
    # Count unique skill categories covered
    has_leadership_keywords = int(any(k in lower for k in ['lead', 'manage', 'lead', 'team', 'mentored', 'directed']))
    has_technical_depth = int(len(TECH_KEYWORDS) > 0 and len(tech_found) > 3)  # More than 3 tech keywords
    has_domain_expertise = int(len(domain_found) > 2)  # More than 2 domain keywords
    features['skill_depth_score'] = has_leadership_keywords + has_technical_depth + has_domain_expertise

    # ── Certification richness ────────────────────────────────────
    # Count certifications instead of just presence/absence
    cert_patterns = [
        r'\b(aws|azure|gcp|kubernetes|docker)\s*(?:certified|certification)',
        r'\b(pmp|cispm|ccna|ccnp|mcitp)\b',
        r'\b(scrum\s*master|product\s*owner|agile)',
        r'\bcertified\s+(?:public\s+)?accountant\b',
        r'\b(cfa|cia|cagr|cpm)',
    ]
    cert_count = sum(len(re.findall(p, lower)) for p in cert_patterns)
    features['certification_count'] = min(cert_count, 10)

    # ── Publication & Recognition ────────────────────────────────
    features['has_publication'] = int(any(w in lower for w in ['published', 'publication', 'paper', 'author', 'co-author']))
    features['has_award'] = int(any(w in lower for w in ['award', 'recognition', 'honored', 'finalist', 'runner-up']))
    features['has_speaking'] = int(any(w in lower for w in ['speaker', 'spoke at', 'conference', 'summit', 'keynote', 'presented']))

    # ── Language proficiency ──────────────────────────────────────
    languages = [
        'english', 'spanish', 'french', 'german', 'chinese', 'japanese', 'korean',
        'hindi', 'tamil', 'telugu', 'kannada', 'marathi', 'bengali', 'punjabi'
    ]
    language_count = 0
    for lang in languages:
        if re.search(rf'\b{lang}\b|{lang}\s*(?:fluent|native|proficient)', lower):
            language_count += 1
    features['language_count'] = language_count

    # ── Achievement keywords ──────────────────────────────────────
    # More granular achievement scoring
    achievement_keywords = [
        'award', 'recognition', 'promoted', 'led', 'achieved', 'exceeded', 'surpassed',
        'milestone', 'breakthrough', 'innovation', 'patent', 'improved', 'reduced',
        'increased', 'grew', 'scaled', 'transformed', 'optimized', 'accelerated'
    ]
    achievement_count = sum(1 for kw in achievement_keywords if kw in lower)
    features['achievement_keyword_count'] = achievement_count

    # ── Commitment indicators ─────────────────────────────────────
    # Signs of long-term value to organizations
    features['has_long_tenure'] = int(features['avg_job_tenure'] >= 3)  # 3+ years average
    features['has_multiple_positions'] = int(features['job_count_estimate'] >= 3)
    features['has_growth_trajectory'] = int(features['career_progression_score_v2'] >= 2)

    return features


FEATURE_NAMES = list(extract_handcrafted_features('').keys())


def features_to_array(features_dict: dict) -> np.ndarray:
    """Convert feature dict to a fixed-order numpy array."""
    return np.array([features_dict.get(f, 0) for f in FEATURE_NAMES], dtype=np.float64)
