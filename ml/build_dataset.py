"""
build_dataset.py — Build an enhanced training dataset for the Resume Analyzer.

Combines three data sources:
1. Original Resume.csv (2,484 pre-extracted text resumes)
2. PDF resumes from dataset/data/data/ folders (extracted via pdfplumber)
3. Synthetic resumes modeled after big-company professionals

Usage:
    python build_dataset.py
"""

import os
import sys
import re
import random
import pandas as pd

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_PATH = os.path.join(SCRIPT_DIR, 'dataset', 'Resume', 'Resume.csv')
PDF_ROOT = os.path.join(SCRIPT_DIR, 'dataset', 'data', 'data')
OUTPUT_CSV = os.path.join(SCRIPT_DIR, 'dataset', 'enhanced_resume_dataset.csv')


# ── 1. Load original CSV ─────────────────────────────────────────────

def load_original_csv():
    print('Loading original Resume.csv...')
    df = pd.read_csv(CSV_PATH)
    df = df[['Resume_str', 'Category']].dropna()
    df['source'] = 'csv_original'
    print(f'  Loaded {len(df)} resumes from CSV')
    return df


# ── 2. Extract text from PDF resumes ─────────────────────────────────

def _extract_pdf_worker(args):
    """Worker function for PDF extraction using PyMuPDF (fast, no hangs)."""
    pdf_path, category = args
    try:
        import fitz  # PyMuPDF
        text_parts = []
        doc = fitz.open(pdf_path)
        for page in doc:
            text = page.get_text()
            if text:
                text_parts.append(text)
        doc.close()
        return (category, '\n'.join(text_parts))
    except Exception:
        return (category, '')


def load_pdf_resumes():
    import multiprocessing
    print('Extracting text from PDF resumes...')
    if not os.path.isdir(PDF_ROOT):
        print(f'  [WARN] PDF directory not found: {PDF_ROOT}')
        return pd.DataFrame(columns=['Resume_str', 'Category', 'source'])

    # Collect all PDF paths with their categories
    tasks = []
    categories = sorted(os.listdir(PDF_ROOT))
    for cat in categories:
        cat_dir = os.path.join(PDF_ROOT, cat)
        if not os.path.isdir(cat_dir):
            continue
        category_name = cat.upper()
        for f in os.listdir(cat_dir):
            if f.lower().endswith('.pdf'):
                tasks.append((os.path.join(cat_dir, f), category_name))

    print(f'  Found {len(tasks)} PDFs across {len(categories)} categories')

    # Process PDFs using multiprocessing pool
    rows = []
    failed = 0
    ctx = multiprocessing.get_context('spawn')
    with ctx.Pool(4) as pool:
        for i, result in enumerate(pool.imap_unordered(_extract_pdf_worker, tasks, chunksize=5)):
            category, text = result
            if len(text.strip()) > 50:
                rows.append({
                    'Resume_str': text,
                    'Category': category,
                    'source': 'pdf_extracted',
                })
            else:
                failed += 1
            if (i + 1) % 100 == 0:
                sys.stdout.write(f'\r  Processed {i+1}/{len(tasks)} PDFs...')
                sys.stdout.flush()

    print(f'\n  Extracted {len(rows)} PDF resumes ({failed} failed/empty)')
    return pd.DataFrame(rows)


# ── 3. Generate synthetic big-company resumes ────────────────────────

# Company profiles for realistic resume generation
COMPANY_PROFILES = {
    'Google': {
        'titles': ['Software Engineer', 'Senior Software Engineer', 'Staff Engineer', 'SRE', 'Product Manager', 'Data Scientist', 'ML Engineer', 'Engineering Manager'],
        'tech': ['Python', 'Java', 'Go', 'C++', 'TensorFlow', 'Kubernetes', 'GCP', 'BigQuery', 'Spanner', 'Borg', 'MapReduce', 'Protocol Buffers', 'gRPC'],
        'projects': ['Google Search ranking algorithm optimization', 'YouTube recommendation system', 'Cloud infrastructure scaling', 'Android framework development', 'Chrome performance optimization'],
    },
    'Microsoft': {
        'titles': ['Software Development Engineer', 'Senior SDE', 'Principal Engineer', 'Program Manager', 'Cloud Solutions Architect', 'DevOps Engineer', 'AI Research Scientist'],
        'tech': ['C#', '.NET', 'Azure', 'TypeScript', 'React', 'Python', 'SQL Server', 'Cosmos DB', 'Power BI', 'Visual Studio', 'Azure DevOps', 'Kubernetes'],
        'projects': ['Azure cloud platform services', 'Microsoft 365 collaboration tools', 'Windows kernel optimization', 'LinkedIn integration services', 'GitHub Copilot development'],
    },
    'Amazon': {
        'titles': ['SDE I', 'SDE II', 'Senior SDE', 'Principal Engineer', 'Solutions Architect', 'Data Engineer', 'TPM'],
        'tech': ['Java', 'Python', 'AWS', 'DynamoDB', 'Lambda', 'S3', 'EC2', 'CloudFormation', 'Redshift', 'Kinesis', 'SQS', 'SNS', 'ECS', 'CDK'],
        'projects': ['AWS Lambda serverless platform', 'Prime delivery optimization', 'Alexa natural language processing', 'Marketplace fraud detection', 'Supply chain automation'],
    },
    'Meta': {
        'titles': ['Software Engineer', 'Production Engineer', 'Research Scientist', 'Data Engineer', 'ML Engineer', 'Engineering Manager'],
        'tech': ['Python', 'Hack', 'React', 'GraphQL', 'PyTorch', 'Presto', 'Hive', 'Cassandra', 'MySQL', 'Buck', 'Flow', 'React Native'],
        'projects': ['News Feed ranking algorithm', 'Instagram Reels recommendation', 'WhatsApp end-to-end encryption', 'Metaverse VR platform', 'Ad targeting optimization'],
    },
    'Apple': {
        'titles': ['Software Engineer', 'Senior Engineer', 'ML/AI Engineer', 'iOS Developer', 'Systems Engineer', 'Hardware Integration Engineer'],
        'tech': ['Swift', 'Objective-C', 'Python', 'C++', 'Metal', 'Core ML', 'ARKit', 'SwiftUI', 'Xcode', 'LLVM', 'WebKit'],
        'projects': ['Siri natural language understanding', 'iOS privacy framework', 'Apple Silicon optimization', 'HealthKit data pipeline', 'Apple Pay security infrastructure'],
    },
    'Netflix': {
        'titles': ['Senior Software Engineer', 'Engineering Manager', 'Data Scientist', 'ML Engineer', 'Platform Engineer', 'SRE'],
        'tech': ['Java', 'Python', 'Spring Boot', 'Cassandra', 'Kafka', 'Elasticsearch', 'AWS', 'Spark', 'Flink', 'gRPC', 'GraphQL'],
        'projects': ['Content recommendation engine', 'Video encoding pipeline', 'A/B testing platform', 'Chaos engineering tools', 'Streaming quality optimization'],
    },
    'Uber': {
        'titles': ['Software Engineer', 'Senior Engineer', 'Staff Engineer', 'Data Scientist', 'ML Engineer', 'Platform Engineer'],
        'tech': ['Go', 'Java', 'Python', 'Node.js', 'MySQL', 'Cassandra', 'Kafka', 'Redis', 'Docker', 'Kubernetes', 'Terraform', 'Jaeger'],
        'projects': ['Real-time ride matching algorithm', 'Surge pricing optimization', 'Driver earnings prediction', 'Uber Eats delivery routing', 'Payment fraud detection'],
    },
    'Infosys': {
        'titles': ['Systems Engineer', 'Senior Systems Engineer', 'Technology Analyst', 'Technology Lead', 'Solution Architect', 'Project Manager', 'Delivery Manager'],
        'tech': ['Java', 'Spring', 'Python', 'Angular', 'React', 'SQL', 'Oracle', 'SAP', 'Selenium', 'REST API', 'Microservices', 'Jenkins', 'Docker'],
        'projects': ['Enterprise digital transformation for Fortune 500 client', 'Banking core system modernization', 'Supply chain management platform', 'Cloud migration for retail client', 'AI-powered customer service platform'],
    },
    'Wipro': {
        'titles': ['Project Engineer', 'Senior Project Engineer', 'Technical Lead', 'Architect', 'Delivery Manager', 'Program Manager'],
        'tech': ['Java', '.NET', 'Python', 'SAP', 'Oracle', 'AWS', 'Azure', 'Selenium', 'DevOps', 'Ansible', 'Terraform', 'ServiceNow'],
        'projects': ['Healthcare data analytics platform', 'Insurance claims automation', 'Telecom network optimization', 'Smart city IoT platform', 'Digital banking transformation'],
    },
    'TCS': {
        'titles': ['Assistant Systems Engineer', 'Systems Engineer', 'IT Analyst', 'Technology Lead', 'Solution Architect', 'Delivery Manager'],
        'tech': ['Java', 'Python', 'C#', 'Angular', 'React', 'Node.js', 'Oracle', 'MongoDB', 'AWS', 'Azure', 'Power BI', 'Tableau', 'Hadoop'],
        'projects': ['Retail analytics dashboard for global chain', 'Automated testing framework for banking client', 'Cloud-native microservices migration', 'AI chatbot for customer service', 'Blockchain-based supply chain tracking'],
    },
    'Deloitte': {
        'titles': ['Consultant', 'Senior Consultant', 'Manager', 'Senior Manager', 'Director', 'Technology Analyst', 'Solution Architect'],
        'tech': ['Python', 'R', 'SQL', 'Tableau', 'Power BI', 'SAP', 'Salesforce', 'AWS', 'Azure', 'Snowflake', 'Alteryx'],
        'projects': ['Digital strategy for Fortune 100 client', 'Data governance framework implementation', 'Cloud migration roadmap', 'AI/ML model for risk assessment', 'Enterprise resource planning overhaul'],
    },
    'Goldman Sachs': {
        'titles': ['Analyst', 'Associate', 'Vice President', 'Executive Director', 'Managing Director', 'Technology Analyst', 'Quantitative Strategist'],
        'tech': ['Java', 'Python', 'C++', 'Slang', 'SecDB', 'React', 'SQL', 'Kafka', 'Docker', 'Kubernetes', 'AWS'],
        'projects': ['Trading platform latency optimization', 'Risk management analytics engine', 'Automated compliance monitoring', 'Client portfolio rebalancing system', 'Real-time market data pipeline'],
    },
}

# Expanded skill sets per category
CATEGORY_SKILLS = {
    'INFORMATION-TECHNOLOGY': ['Python', 'Java', 'JavaScript', 'React', 'Node.js', 'SQL', 'AWS', 'Docker', 'Kubernetes', 'Git', 'REST API', 'Microservices', 'CI/CD', 'Agile', 'Linux'],
    'ENGINEERING': ['AutoCAD', 'MATLAB', 'SolidWorks', 'Python', 'C++', 'Finite Element Analysis', 'Project Management', 'Quality Assurance', 'Six Sigma', 'Technical Documentation'],
    'FINANCE': ['Financial Modeling', 'Excel', 'Python', 'R', 'SQL', 'Bloomberg Terminal', 'Risk Management', 'Valuation', 'Forecasting', 'Financial Reporting', 'GAAP', 'SAP'],
    'HEALTHCARE': ['EMR', 'HIPAA', 'Patient Care', 'Clinical Research', 'Medical Terminology', 'Quality Improvement', 'Python', 'R', 'SAS', 'Biostatistics'],
    'HR': ['Workday', 'SAP SuccessFactors', 'Talent Acquisition', 'Employee Relations', 'HRIS', 'Performance Management', 'Compensation', 'Benefits Administration', 'Labor Law'],
    'SALES': ['Salesforce', 'CRM', 'Lead Generation', 'Pipeline Management', 'Negotiation', 'Account Management', 'Revenue Growth', 'B2B', 'B2C', 'Cold Calling'],
    'DESIGNER': ['Figma', 'Adobe XD', 'Sketch', 'Photoshop', 'Illustrator', 'UI/UX Design', 'Wireframing', 'Prototyping', 'Design Systems', 'User Research'],
    'BANKING': ['Risk Assessment', 'Compliance', 'KYC', 'AML', 'Credit Analysis', 'Loan Processing', 'Financial Regulations', 'Core Banking', 'Treasury Management'],
    'CONSULTANT': ['Strategy', 'Business Analysis', 'Stakeholder Management', 'Process Improvement', 'Change Management', 'Data Analytics', 'Presentation', 'Project Management'],
    'DIGITAL-MEDIA': ['SEO', 'SEM', 'Google Analytics', 'Social Media Marketing', 'Content Strategy', 'HTML/CSS', 'WordPress', 'Hootsuite', 'A/B Testing', 'Email Marketing'],
    'BUSINESS-DEVELOPMENT': ['Market Research', 'Strategic Partnerships', 'Revenue Growth', 'CRM', 'Pipeline Management', 'Contract Negotiation', 'Go-to-Market Strategy'],
    'TEACHER': ['Curriculum Development', 'Lesson Planning', 'Student Assessment', 'Classroom Management', 'EdTech', 'Differentiated Instruction', 'IEP Development'],
    'ACCOUNTANT': ['QuickBooks', 'SAP', 'GAAP', 'Tax Preparation', 'Auditing', 'Financial Reporting', 'Accounts Payable', 'Accounts Receivable', 'Budgeting'],
    'CONSTRUCTION': ['AutoCAD', 'Project Management', 'Blueprint Reading', 'OSHA', 'Scheduling', 'Cost Estimation', 'BIM', 'Primavera P6', 'Quality Control'],
    'PUBLIC-RELATIONS': ['Media Relations', 'Press Releases', 'Crisis Management', 'Content Creation', 'Event Planning', 'Brand Management', 'Social Media', 'Copywriting'],
}

UNIVERSITIES = [
    'MIT', 'Stanford University', 'Carnegie Mellon University', 'UC Berkeley',
    'Georgia Tech', 'University of Michigan', 'IIT Bombay', 'IIT Delhi',
    'IIT Madras', 'NIT Trichy', 'BITS Pilani', 'University of Illinois',
    'Caltech', 'Harvard University', 'University of Texas at Austin',
    'University of Washington', 'Cornell University', 'Purdue University',
    'University of Waterloo', 'ETH Zurich', 'NUS Singapore',
    'University of Toronto', 'Columbia University', 'University of Pennsylvania',
]

CERTIFICATIONS = [
    'AWS Solutions Architect', 'AWS Developer Associate', 'Google Cloud Professional',
    'Azure Administrator', 'Azure Solutions Architect', 'Certified Kubernetes Administrator',
    'PMP', 'Scrum Master (CSM)', 'Certified Ethical Hacker (CEH)',
    'Cisco CCNA', 'Cisco CCNP', 'CompTIA Security+', 'ITIL Foundation',
    'Salesforce Administrator', 'Tableau Desktop Specialist', 'Six Sigma Green Belt',
    'CFA Level I', 'CFA Level II', 'CPA', 'Google Analytics Certified',
    'TensorFlow Developer Certificate', 'Deep Learning Specialization',
    'Professional Scrum Master', 'SAFe Agilist',
]

ACTION_VERBS = [
    'Spearheaded', 'Architected', 'Engineered', 'Optimized', 'Streamlined',
    'Orchestrated', 'Pioneered', 'Revolutionized', 'Transformed', 'Accelerated',
    'Implemented', 'Developed', 'Built', 'Designed', 'Launched',
    'Led', 'Managed', 'Delivered', 'Integrated', 'Automated',
    'Drove', 'Established', 'Mentored', 'Scaled', 'Reduced',
]


def _generate_bullet_points(company, role, tech_stack, n=4):
    """Generate realistic metric-driven bullet points."""
    templates = [
        f"{random.choice(ACTION_VERBS)} {random.choice(['a', 'the'])} {random.choice(['high-availability', 'distributed', 'scalable', 'real-time', 'cloud-native', 'event-driven'])} {random.choice(['platform', 'system', 'service', 'pipeline', 'application'])} using {random.choice(tech_stack)} and {random.choice(tech_stack)}, serving {random.randint(1,50)}M+ users with 99.{random.randint(9,99)}% uptime",
        f"{random.choice(ACTION_VERBS)} system performance by {random.randint(15,80)}% through {random.choice(['caching optimization', 'database query tuning', 'algorithm improvements', 'microservices decomposition', 'load balancing', 'async processing'])}",
        f"{random.choice(ACTION_VERBS)} {random.choice(['data pipeline', 'CI/CD pipeline', 'monitoring framework', 'testing infrastructure', 'deployment automation'])} reducing {random.choice(['deployment time', 'error rates', 'latency', 'infrastructure costs', 'manual effort'])} by {random.randint(30,70)}%",
        f"{random.choice(ACTION_VERBS)} a team of {random.randint(3,15)} engineers to deliver {random.choice(['critical features', 'platform migration', 'product launch', 'infrastructure overhaul', 'security improvements'])} {random.randint(1,4)} weeks ahead of schedule",
        f"{random.choice(ACTION_VERBS)} {random.choice(tech_stack)}-based {random.choice(['microservice', 'API gateway', 'data processing layer', 'ML inference pipeline', 'notification system'])} handling {random.randint(10,500)}K requests/second",
        f"{random.choice(ACTION_VERBS)} {random.choice(['code review', 'design review', 'architecture review', 'incident response'])} processes, improving {random.choice(['code quality', 'team velocity', 'response time', 'release frequency'])} by {random.randint(20,60)}%",
        f"{random.choice(ACTION_VERBS)} {random.choice(['A/B testing framework', 'feature flag system', 'experimentation platform'])} enabling {random.randint(50,200)}+ concurrent experiments impacting ${random.randint(1,50)}M in annual revenue",
    ]
    random.shuffle(templates)
    return templates[:n]


def _generate_resume(company, profile, category, years_exp):
    """Generate a single synthetic resume."""
    title = random.choice(profile['titles'])
    tech = profile['tech']
    projects = profile['projects']
    uni = random.choice(UNIVERSITIES)
    degree = random.choice(['B.S.', 'B.Tech', 'M.S.', 'M.Tech', 'MBA', 'B.E.'])
    major = random.choice(['Computer Science', 'Software Engineering', 'Information Technology', 'Electrical Engineering', 'Data Science', 'Business Administration', 'Finance', 'Mathematics'])
    grad_year = random.randint(2008, 2023)
    certs = random.sample(CERTIFICATIONS, k=min(random.randint(1, 4), len(CERTIFICATIONS)))

    # Get category-specific skills if available
    cat_skills = CATEGORY_SKILLS.get(category, [])
    all_skills = list(set(tech + cat_skills))
    random.shuffle(all_skills)

    # Build resume text
    resume_parts = []

    # Header
    first_names = ['Arun', 'Priya', 'James', 'Sarah', 'Raj', 'Emily', 'Carlos', 'Wei', 'Michael', 'Fatima', 'John', 'Ananya', 'David', 'Sneha', 'Alex', 'Meera', 'Chris', 'Kavya', 'Tom', 'Riya']
    last_names = ['Kumar', 'Patel', 'Smith', 'Johnson', 'Chen', 'Garcia', 'Singh', 'Williams', 'Brown', 'Lee', 'Davis', 'Sharma', 'Wilson', 'Martinez', 'Anderson', 'Reddy', 'Gupta', 'Taylor', 'Thomas', 'Verma']
    name = f"{random.choice(first_names)} {random.choice(last_names)}"
    email = f"{name.lower().replace(' ', '.')}@{random.choice(['gmail.com', 'outlook.com', 'yahoo.com'])}"
    phone = f"+1-{random.randint(200,999)}-{random.randint(100,999)}-{random.randint(1000,9999)}"

    resume_parts.append(f"{name}")
    resume_parts.append(f"{title} | {company}")
    resume_parts.append(f"Email: {email} | Phone: {phone}")
    resume_parts.append(f"LinkedIn: linkedin.com/in/{name.lower().replace(' ', '-')}")
    resume_parts.append(f"GitHub: github.com/{name.lower().replace(' ', '')}")
    resume_parts.append("")

    # Summary
    resume_parts.append("PROFESSIONAL SUMMARY")
    resume_parts.append(f"Results-driven {title} with {years_exp}+ years of experience at {company}. "
                       f"Expert in {', '.join(random.sample(all_skills, min(5, len(all_skills))))}. "
                       f"Proven track record of delivering high-impact solutions that drive business growth and technical excellence. "
                       f"Strong background in {random.choice(['distributed systems', 'cloud architecture', 'full-stack development', 'machine learning', 'data engineering', 'platform engineering'])} "
                       f"with experience leading cross-functional teams of up to {random.randint(5, 25)} engineers.")
    resume_parts.append("")

    # Experience
    resume_parts.append("WORK EXPERIENCE")
    resume_parts.append("")

    # Current role
    resume_parts.append(f"{title} — {company}")
    resume_parts.append(f"{2024 - years_exp} – Present")
    bullets = _generate_bullet_points(company, title, tech, n=random.randint(4, 6))
    for b in bullets:
        resume_parts.append(f"• {b}")
    resume_parts.append("")

    # Previous role
    if years_exp > 3:
        prev_company = random.choice(list(COMPANY_PROFILES.keys()))
        while prev_company == company:
            prev_company = random.choice(list(COMPANY_PROFILES.keys()))
        prev_title = random.choice(COMPANY_PROFILES[prev_company]['titles'])
        prev_tech = COMPANY_PROFILES[prev_company]['tech']
        resume_parts.append(f"{prev_title} — {prev_company}")
        resume_parts.append(f"{2024 - years_exp - random.randint(2, 4)} – {2024 - years_exp}")
        prev_bullets = _generate_bullet_points(prev_company, prev_title, prev_tech, n=random.randint(3, 5))
        for b in prev_bullets:
            resume_parts.append(f"• {b}")
        resume_parts.append("")

    # Skills
    resume_parts.append("TECHNICAL SKILLS")
    skill_display = all_skills[:random.randint(10, min(18, len(all_skills)))]
    resume_parts.append(f"Languages & Frameworks: {', '.join(skill_display[:len(skill_display)//2])}")
    resume_parts.append(f"Tools & Platforms: {', '.join(skill_display[len(skill_display)//2:])}")
    resume_parts.append("")

    # Projects
    resume_parts.append("KEY PROJECTS")
    for proj in random.sample(projects, min(2, len(projects))):
        resume_parts.append(f"• {proj}")
    resume_parts.append("")

    # Education
    resume_parts.append("EDUCATION")
    resume_parts.append(f"{degree} in {major}")
    resume_parts.append(f"{uni}, {grad_year}")
    if random.random() > 0.5:
        resume_parts.append(f"GPA: {random.uniform(3.3, 4.0):.2f}/4.0")
    resume_parts.append("")

    # Certifications
    resume_parts.append("CERTIFICATIONS")
    for cert in certs:
        resume_parts.append(f"• {cert}")
    resume_parts.append("")

    # Awards (sometimes)
    if random.random() > 0.4:
        resume_parts.append("AWARDS & ACHIEVEMENTS")
        awards = [
            f"Employee of the Quarter, {company} ({random.randint(2020, 2024)})",
            f"Hackathon Winner — {random.choice(['Internal Innovation Challenge', 'Company-wide Hackathon', 'Tech Summit'])} ({random.randint(2020, 2024)})",
            f"Patent holder for {random.choice(['distributed caching system', 'real-time anomaly detection', 'efficient data serialization', 'privacy-preserving ML'])} ({random.randint(2019, 2024)})",
            f"Speaker at {random.choice(['KubeCon', 'PyCon', 'AWS re:Invent', 'Google I/O', 'Tech Conference'])} ({random.randint(2021, 2024)})",
        ]
        for a in random.sample(awards, min(2, len(awards))):
            resume_parts.append(f"• {a}")

    return '\n'.join(resume_parts)


def generate_synthetic_resumes(n_per_company=25):
    """Generate synthetic resumes from big company templates."""
    print(f'Generating synthetic big-company resumes ({n_per_company} per company)...')
    rows = []

    # Company → category mapping
    company_category_map = {
        'Google': 'INFORMATION-TECHNOLOGY',
        'Microsoft': 'INFORMATION-TECHNOLOGY',
        'Amazon': 'INFORMATION-TECHNOLOGY',
        'Meta': 'INFORMATION-TECHNOLOGY',
        'Apple': 'INFORMATION-TECHNOLOGY',
        'Netflix': 'INFORMATION-TECHNOLOGY',
        'Uber': 'INFORMATION-TECHNOLOGY',
        'Infosys': 'INFORMATION-TECHNOLOGY',
        'Wipro': 'INFORMATION-TECHNOLOGY',
        'TCS': 'INFORMATION-TECHNOLOGY',
        'Deloitte': 'CONSULTANT',
        'Goldman Sachs': 'FINANCE',
    }

    for company, profile in COMPANY_PROFILES.items():
        category = company_category_map.get(company, 'INFORMATION-TECHNOLOGY')
        for _ in range(n_per_company):
            years_exp = random.randint(2, 15)
            resume_text = _generate_resume(company, profile, category, years_exp)
            rows.append({
                'Resume_str': resume_text,
                'Category': category,
                'source': f'synthetic_{company.lower().replace(" ", "_")}',
            })

    # Also generate for non-IT categories (balanced — 60 per category)
    non_it_templates = {
        'HEALTHCARE': {
            'companies': ['Mayo Clinic', 'Johns Hopkins', 'Cleveland Clinic', 'Kaiser Permanente', 'Mass General', 'Mount Sinai', 'Stanford Health', 'UCSF Medical'],
            'titles': ['Registered Nurse', 'Clinical Research Coordinator', 'Healthcare Administrator', 'Medical Technologist', 'Physician Assistant', 'Nurse Practitioner', 'Medical Records Specialist', 'Patient Care Coordinator'],
            'skills': ['EMR', 'HIPAA', 'Patient Care', 'Clinical Research', 'Epic Systems', 'Cerner', 'Quality Improvement', 'BLS', 'ACLS', 'Infection Control', 'ICD-10', 'Medical Terminology', 'Triage', 'Vital Signs'],
            'bullets': [
                'patient satisfaction scores by {pct}% through improved care protocols',
                'a team of {team} clinical staff across {num} departments',
                'HIPAA compliance training for {num}+ healthcare professionals',
                'patient readmission rates by {pct}% through discharge planning improvements',
                'EMR documentation accuracy to {high_pct}% across the department',
            ],
        },
        'FINANCE': {
            'companies': ['JP Morgan', 'Morgan Stanley', 'BlackRock', 'Citadel', 'Two Sigma', 'Fidelity', 'Vanguard', 'Charles Schwab'],
            'titles': ['Financial Analyst', 'Investment Banking Analyst', 'Portfolio Manager', 'Risk Analyst', 'Quantitative Analyst', 'Credit Analyst', 'Treasury Analyst', 'Compliance Officer'],
            'skills': ['Financial Modeling', 'Bloomberg', 'Python', 'R', 'SQL', 'VBA', 'Excel', 'Risk Management', 'Valuation', 'DCF', 'M&A', 'GAAP', 'IFRS', 'Capital Markets'],
            'bullets': [
                'financial models for ${dollar}M+ transactions resulting in {pct}% revenue growth',
                'risk exposure by ${dollar}M through improved hedging strategies',
                'a portfolio of ${dollar}M+ in assets under management',
                'quarterly financial reports reducing close time by {pct}%',
                'due diligence on {num}+ M&A transactions valued at ${dollar}M total',
            ],
        },
        'SALES': {
            'companies': ['Salesforce', 'Oracle', 'SAP', 'HubSpot', 'Zendesk', 'Microsoft', 'IBM', 'ServiceNow'],
            'titles': ['Account Executive', 'Sales Manager', 'Business Development Rep', 'Enterprise Sales', 'Sales Engineer', 'Regional Sales Director', 'Inside Sales Manager', 'Channel Partner Manager'],
            'skills': ['Salesforce CRM', 'Pipeline Management', 'Negotiation', 'Lead Generation', 'Revenue Growth', 'B2B', 'Cold Calling', 'Forecasting', 'Solution Selling', 'Account Management'],
            'bullets': [
                '${dollar}M+ in annual revenue exceeding quota by {pct}%',
                'a sales team of {team} reps achieving {pct}% of quarterly targets',
                'client acquisition by {pct}% through strategic prospecting',
                'enterprise deals worth ${dollar}M+ with Fortune 500 clients',
                'sales pipeline of ${dollar}M+ with {pct}% conversion rate',
            ],
        },
        'HR': {
            'companies': ['Workday', 'ADP', 'Mercer', 'Korn Ferry', 'Randstad', 'Robert Half', 'ManpowerGroup', 'Heidrick & Struggles'],
            'titles': ['HR Manager', 'Talent Acquisition Lead', 'HR Business Partner', 'Compensation Analyst', 'L&D Specialist', 'Employee Relations Manager', 'HR Director', 'Recruiting Coordinator'],
            'skills': ['Workday', 'SAP SuccessFactors', 'Talent Management', 'Employee Relations', 'Compensation & Benefits', 'HRIS', 'ATS', 'Performance Management', 'Labor Law', 'DEI'],
            'bullets': [
                'talent acquisition for {num}+ positions across {num} departments',
                'employee turnover by {pct}% through engagement initiatives',
                'onboarding programs reducing time-to-productivity by {pct}%',
                'compensation benchmarking for {num}+ roles across the organization',
                'diversity hiring by {pct}% through inclusive recruitment strategies',
            ],
        },
        'DESIGNER': {
            'companies': ['Apple', 'Airbnb', 'Spotify', 'Adobe', 'Canva', 'Figma', 'Pinterest', 'Etsy'],
            'titles': ['UX Designer', 'UI Designer', 'Product Designer', 'Design Lead', 'Visual Designer', 'UX Researcher', 'Interaction Designer', 'Brand Designer'],
            'skills': ['Figma', 'Sketch', 'Adobe XD', 'Photoshop', 'Illustrator', 'InVision', 'User Research', 'Wireframing', 'Prototyping', 'Design Systems', 'Usability Testing'],
            'bullets': [
                'user engagement by {pct}% through redesigned {feature} experience',
                '{num}+ user research sessions informing product design decisions',
                'a design system with {num}+ reusable components adopted by {team} teams',
                'task completion rates by {pct}% through usability improvements',
                'A/B tests resulting in {pct}% conversion uplift on key user flows',
            ],
        },
        'ACCOUNTANT': {
            'companies': ['Deloitte', 'PwC', 'EY', 'KPMG', 'Grant Thornton', 'BDO', 'RSM', 'Crowe'],
            'titles': ['Senior Accountant', 'Staff Accountant', 'Tax Accountant', 'Audit Associate', 'Controller', 'Accounts Payable Manager', 'Financial Reporting Analyst', 'Bookkeeper'],
            'skills': ['QuickBooks', 'SAP', 'GAAP', 'Tax Preparation', 'Auditing', 'Financial Reporting', 'Accounts Payable', 'Accounts Receivable', 'Budgeting', 'Excel', 'General Ledger', 'Reconciliation'],
            'bullets': [
                'month-end close process reducing close time from {num} to {num2} days',
                'annual audits for clients with ${dollar}M+ in revenue',
                'tax compliance for {num}+ corporate entities saving ${dollar}K annually',
                'accounts payable/receivable for ${dollar}M+ in monthly transactions',
                'financial reporting accuracy by {pct}% through improved controls',
            ],
        },
        'TEACHER': {
            'companies': ['KIPP', 'Teach For America', 'Success Academy', 'Charter Schools', 'Public Schools', 'International Schools', 'Montessori', 'University'],
            'titles': ['High School Teacher', 'Elementary Teacher', 'Special Education Teacher', 'ESL Teacher', 'Curriculum Coordinator', 'Department Head', 'Instructional Coach', 'Professor'],
            'skills': ['Curriculum Development', 'Lesson Planning', 'Student Assessment', 'Classroom Management', 'Google Classroom', 'Differentiated Instruction', 'IEP', 'EdTech', 'STEM', 'Special Education'],
            'bullets': [
                'student test scores by {pct}% through differentiated instruction',
                'curriculum for {num}+ courses aligned with state standards',
                '{num}+ students across {num} grade levels per semester',
                'an after-school tutoring program improving pass rates by {pct}%',
                'parent engagement by {pct}% through regular communication and conferences',
            ],
        },
        'CONSTRUCTION': {
            'companies': ['Bechtel', 'Turner Construction', 'Skanska', 'Fluor', 'AECOM', 'Jacobs', 'DPR Construction', 'PCL Construction'],
            'titles': ['Project Manager', 'Site Supervisor', 'Construction Manager', 'Estimator', 'Safety Manager', 'Superintendent', 'Quality Control Manager', 'Civil Engineer'],
            'skills': ['Project Management', 'AutoCAD', 'Primavera P6', 'Blueprint Reading', 'OSHA', 'Cost Estimation', 'BIM', 'Scheduling', 'Quality Control', 'Subcontractor Management'],
            'bullets': [
                '${dollar}M construction projects delivered on time and under budget',
                'a team of {team} workers across {num} active job sites',
                'safety incidents by {pct}% through enhanced OSHA training programs',
                'project scheduling reducing completion time by {num} weeks',
                'cost overruns by {pct}% through improved estimation and procurement',
            ],
        },
        'BANKING': {
            'companies': ['Bank of America', 'Wells Fargo', 'Citibank', 'HSBC', 'Barclays', 'Deutsche Bank', 'UBS', 'Standard Chartered'],
            'titles': ['Branch Manager', 'Relationship Manager', 'Credit Analyst', 'Loan Officer', 'Compliance Officer', 'Operations Manager', 'Wealth Advisor', 'Treasury Manager'],
            'skills': ['Credit Analysis', 'KYC', 'AML', 'Risk Management', 'Loan Processing', 'Compliance', 'Treasury', 'Core Banking', 'Customer Relationship', 'Financial Regulations'],
            'bullets': [
                'a loan portfolio of ${dollar}M+ with delinquency rates under {pct}%',
                'KYC/AML compliance achieving {high_pct}% audit pass rate',
                'branch revenue by {pct}% through cross-selling and upselling',
                '{num}+ client relationships with combined assets of ${dollar}M+',
                'loan processing time by {pct}% through process automation',
            ],
        },
        'BPO': {
            'companies': ['Accenture', 'Concentrix', 'Teleperformance', 'Genpact', 'WNS', 'EXL', 'Conduent', 'Sutherland'],
            'titles': ['Team Lead', 'Process Manager', 'Quality Analyst', 'Operations Manager', 'Training Manager', 'Customer Service Rep', 'Process Trainer', 'Transition Manager'],
            'skills': ['Customer Service', 'Quality Assurance', 'SLA Management', 'CRM', 'Process Improvement', 'Team Management', 'Training', 'Six Sigma', 'Workforce Management', 'KPI Reporting'],
            'bullets': [
                'customer satisfaction scores by {pct}% across a team of {team} agents',
                'SLA compliance of {high_pct}% managing {num}K+ monthly interactions',
                'average handle time by {pct}% through process optimization',
                'training programs onboarding {num}+ new hires per quarter',
                'first call resolution rates by {pct}% to {high_pct}%',
            ],
        },
        'PUBLIC-RELATIONS': {
            'companies': ['Edelman', 'Weber Shandwick', 'FleishmanHillard', 'Burson', 'Ogilvy', 'Ketchum', 'Hill+Knowlton', 'BCW'],
            'titles': ['PR Manager', 'Communications Specialist', 'Media Relations Manager', 'PR Director', 'Content Manager', 'Crisis Communications Lead', 'Social Media Manager', 'Brand Strategist'],
            'skills': ['Media Relations', 'Press Releases', 'Crisis Management', 'Social Media', 'Content Creation', 'Brand Management', 'Event Planning', 'Copywriting', 'Cision', 'Media Monitoring'],
            'bullets': [
                '{num}+ media placements across top-tier outlets increasing coverage by {pct}%',
                'crisis communication strategies protecting brand reputation for {num}+ incidents',
                'social media engagement by {pct}% through strategic content planning',
                'press events and product launches attracting {num}+ media attendees',
                'brand awareness by {pct}% measured through media impressions and sentiment',
            ],
        },
    }

    for category, template in non_it_templates.items():
        for _ in range(60):
            company = random.choice(template['companies'])
            title = random.choice(template['titles'])
            skills = template['skills']
            years = random.randint(2, 12)
            uni = random.choice(UNIVERSITIES)
            name = f"{random.choice(['Arun', 'Priya', 'James', 'Sarah', 'Raj', 'Emily', 'Carlos', 'Wei', 'Michael', 'Fatima'])} {random.choice(['Kumar', 'Smith', 'Chen', 'Garcia', 'Williams', 'Patel', 'Brown', 'Lee', 'Singh', 'Johnson'])}"

            # Generate domain-specific bullet points
            bullet_templates = template.get('bullets', [])
            bullets = []
            for bt in random.sample(bullet_templates, min(4, len(bullet_templates))):
                b = bt.format(
                    pct=random.randint(15, 60),
                    num=random.randint(5, 50),
                    num2=random.randint(2, 4),
                    team=random.randint(3, 20),
                    dollar=random.randint(1, 100),
                    high_pct=random.randint(90, 99),
                    feature=random.choice(['checkout', 'onboarding', 'dashboard', 'search', 'profile']),
                )
                bullets.append(b)

            # Determine degree based on category
            degree_map = {
                'HEALTHCARE': ['B.S. in Nursing', 'M.S. in Healthcare Administration', 'B.S. in Biology', 'Doctor of Nursing Practice'],
                'FINANCE': ['B.S. in Finance', 'MBA', 'M.S. in Financial Engineering', 'B.A. in Economics'],
                'ACCOUNTANT': ['B.S. in Accounting', 'M.S. in Accounting', 'MBA', 'B.Com'],
                'TEACHER': ['B.Ed.', 'M.Ed.', 'B.A. in Education', 'M.A. in Teaching'],
                'CONSTRUCTION': ['B.S. in Civil Engineering', 'B.S. in Construction Management', 'A.S. in Building Technology'],
                'BANKING': ['B.S. in Finance', 'MBA', 'B.Com', 'M.S. in Banking'],
                'HR': ['B.A. in Human Resources', 'MBA in HR', 'M.S. in Organizational Development'],
                'SALES': ['B.A. in Business', 'MBA', 'B.S. in Marketing'],
                'DESIGNER': ['B.F.A. in Design', 'M.F.A.', 'B.A. in Visual Communication'],
                'BPO': ['B.A. in Business', 'B.Com', 'MBA in Operations'],
                'PUBLIC-RELATIONS': ['B.A. in Communications', 'M.A. in Public Relations', 'B.A. in Journalism'],
            }
            degree = random.choice(degree_map.get(category, ['B.S.', 'B.A.', 'M.S.', 'MBA']))

            parts = [
                f"{name}",
                f"{title} | {company}",
                f"Email: {name.lower().replace(' ', '.')}@gmail.com | Phone: +1-{random.randint(200,999)}-{random.randint(100,999)}-{random.randint(1000,9999)}",
                f"LinkedIn: linkedin.com/in/{name.lower().replace(' ', '-')}",
                "",
                "PROFESSIONAL SUMMARY",
                f"Accomplished {title} with {years}+ years at {company}. Expertise in {', '.join(random.sample(skills, min(4, len(skills))))}. Proven ability to drive results and lead cross-functional initiatives.",
                "",
                "WORK EXPERIENCE",
                "",
                f"{title} — {company}",
                f"{2024 - years} – Present",
            ]
            for b in bullets:
                parts.append(f"• {random.choice(ACTION_VERBS)} {b}")
            parts.extend([
                "",
                "SKILLS",
                f"{', '.join(skills)}",
                "",
                "EDUCATION",
                f"{degree}",
                f"{uni}, {random.randint(2008, 2022)}",
                "",
                "CERTIFICATIONS",
                f"• {random.choice(CERTIFICATIONS)}",
            ])
            rows.append({
                'Resume_str': '\n'.join(parts),
                'Category': category,
                'source': f'synthetic_{category.lower()}',
            })

    print(f'  Generated {len(rows)} synthetic resumes')
    return pd.DataFrame(rows)


# ── Main: Build enhanced dataset ─────────────────────────────────────

def main():
    random.seed(42)

    # 1. Original CSV
    df_csv = load_original_csv()

    # 2. PDF extraction
    df_pdf = load_pdf_resumes()

    # 3. Synthetic big-company resumes
    df_synthetic = generate_synthetic_resumes(n_per_company=25)

    # Combine
    df_combined = pd.concat([df_csv, df_pdf, df_synthetic], ignore_index=True)

    # Deduplicate by resume text similarity (exact matches)
    initial_count = len(df_combined)
    df_combined = df_combined.drop_duplicates(subset=['Resume_str'], keep='first')
    print(f'\nDeduplication: {initial_count} -> {len(df_combined)} (removed {initial_count - len(df_combined)} exact duplicates)')

    # Filter out very short resumes
    df_combined = df_combined[df_combined['Resume_str'].str.split().str.len() >= 20]

    print(f'\nFinal dataset: {len(df_combined)} resumes')
    print(f'Categories ({df_combined["Category"].nunique()}): {", ".join(sorted(df_combined["Category"].unique()))}')
    print(f'\nSource breakdown:')
    print(df_combined['source'].value_counts().to_string())
    print(f'\nCategory breakdown:')
    print(df_combined['Category'].value_counts().to_string())

    # Save
    df_combined[['Resume_str', 'Category']].to_csv(OUTPUT_CSV, index=False)
    print(f'\n[OK] Enhanced dataset saved to: {OUTPUT_CSV}')


if __name__ == '__main__':
    main()
