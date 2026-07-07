const Resume = require('../models/Resume');
const User = require('../models/User');
const Job = require('../models/Job');
const Interview = require('../models/Interview');
const { refreshJobsCache, buildJobDedupeKey, MAX_JOB_AGE_DAYS } = require('../services/jobIngestionService');

const DAY_MS = 24 * 60 * 60 * 1000;
const JOB_QUERY_LIMIT_MAX = 300;
const JOB_QUERY_LIMIT_DEFAULT = 120;
const MIN_PERSONALIZED_RESULTS = Math.max(12, Number(process.env.JOB_MIN_PERSONALIZED_RESULTS || 24));
const PRIORITY_WINDOW_HOURS = Math.max(1, Number(process.env.JOB_PRIORITY_WINDOW_HOURS || 24));
const MIN_PRIORITY_RESULTS = Math.max(6, Number(process.env.JOB_MIN_PRIORITY_RESULTS || 12));

const stopWords = new Set([
  'a',
  'an',
  'and',
  'at',
  'for',
  'from',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
  'role',
  'developer',
  'engineer',
  'specialist',
  'lead',
  'senior',
  'junior',
  'company',
]);

const logoPalette = ['#7c6cf0', '#00d4cf', '#ff6b9d', '#ffd166', '#00e09e', '#61dafb', '#ff5252'];
const VALID_JOB_SOURCES = new Set(['internshala', 'unstop', 'adzuna', 'usajobs', 'jooble']);

// Platform name mapping - maps source to human-readable platform names
const PLATFORM_NAME_MAP = {
  internshala: 'Internshala',
  unstop: 'Unstop',
  linkedin: 'LinkedIn',
  adzuna: 'Adzuna',
  usajobs: 'USAJobs',
  jooble: 'Jooble',
  fallback: 'Internal Database',
};

const MIN_VALIDATED_MATCH_SCORE = Math.max(55, Number(process.env.JOB_MIN_VALIDATED_MATCH_SCORE || 70));
const MIN_SKILL_HITS_WITH_SIGNALS = Math.max(1, Number(process.env.JOB_MIN_SKILL_HITS_WITH_SIGNALS || 1));
const SCORE_WEIGHT_SKILL = Number(process.env.JOB_SCORE_WEIGHT_SKILL || 0.5);
const SCORE_WEIGHT_EXPERIENCE = Number(process.env.JOB_SCORE_WEIGHT_EXPERIENCE || 0.2);
const SCORE_WEIGHT_LOCATION = Number(process.env.JOB_SCORE_WEIGHT_LOCATION || 0.2);
const SCORE_WEIGHT_INTERVIEW = Number(process.env.JOB_SCORE_WEIGHT_INTERVIEW || 0.1);

const FIELD_PROFILES = [
  {
    key: 'finance-accounting',
    label: 'Finance & Accounting',
    sector: 'Finance',
    include: [
      'ca',
      'chartered accountant',
      'accounting',
      'accounts',
      'audit',
      'tax',
      'taxation',
      'gst',
      'tally',
      'bookkeeping',
      'finance',
      'financial analysis',
      'fp&a',
      'banking',
      'compliance',
    ],
  },
  {
    key: 'data-ai',
    label: 'Data & AI',
    sector: 'Technology',
    include: [
      'data science',
      'data analyst',
      'machine learning',
      'artificial intelligence',
      'ai',
      'ml',
      'python',
      'statistics',
      'sql',
      'pytorch',
      'tensorflow',
      'nlp',
      'analytics',
    ],
  },
  {
    key: 'software-development',
    label: 'Software Development',
    sector: 'Technology',
    include: [
      'software',
      'developer',
      'engineer',
      'frontend',
      'backend',
      'full stack',
      'react',
      'node',
      'javascript',
      'typescript',
      'java',
      'spring',
      'api',
      'web development',
    ],
  },
  {
    key: 'marketing-sales',
    label: 'Marketing & Sales',
    sector: 'Business',
    include: [
      'marketing',
      'sales',
      'seo',
      'content',
      'social media',
      'branding',
      'growth',
      'business development',
      'lead generation',
    ],
  },
  {
    key: 'design-creative',
    label: 'Design & Creative',
    sector: 'Creative',
    include: ['design', 'ui', 'ux', 'figma', 'graphic', 'video editing', 'motion', 'visual design'],
  },
  {
    key: 'education-teaching',
    label: 'Education & Teaching',
    sector: 'Education',
    include: ['teacher', 'teaching', 'tutor', 'faculty', 'trainer', 'curriculum', 'subject matter expert'],
  },
];

function normalizeTerm(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/node\.js/g, 'nodejs')
    .replace(/next\.js/g, 'nextjs')
    .replace(/react\.js/g, 'react')
    .replace(/express\.js/g, 'express')
    .replace(/c\+\+/g, 'cplusplus')
    .replace(/c#/g, 'csharp')
    .replace(/ci\/cd/g, 'cicd')
    .replace(/ui\/ux/g, 'ui ux')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDescriptionText(value = '') {
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\.{3,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function uniqueStrings(values = []) {
  const seen = new Set();
  const result = [];

  values.forEach((value) => {
    const normalized = normalizeTerm(value);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    result.push(value);
  });

  return result;
}

function termsMatch(left, right) {
  const a = normalizeTerm(left);
  const b = normalizeTerm(right);

  if (!a || !b) return false;
  if (a === b) return true;

  const aTokens = a.split(' ');
  const bTokens = b.split(' ');

  if (aTokens.includes(b) || bTokens.includes(a)) return true;
  if (a.length >= 5 && b.length >= 5 && (a.includes(b) || b.includes(a))) return true;

  return false;
}

function tokenize(value = '') {
  return normalizeTerm(value)
    .split(' ')
    .filter((token) => token && !stopWords.has(token));
}

function overlapRatio(sourceTokens = [], targetTokens = []) {
  if (!sourceTokens.length || !targetTokens.length) return 0;

  const target = new Set(targetTokens);
  const matches = sourceTokens.filter((token) => target.has(token));
  return matches.length / sourceTokens.length;
}

function textContainsTerm(text, term) {
  const a = normalizeTerm(text);
  const b = normalizeTerm(term);
  return Boolean(a && b && a.includes(b));
}

function scoreProfileFit(text, terms = []) {
  return terms.reduce((score, term) => (textContainsTerm(text, term) ? score + 1 : score), 0);
}

function inferFieldFromText(text = '') {
  const ranked = FIELD_PROFILES.map((profile) => ({
    ...profile,
    score: scoreProfileFit(text, profile.include),
  })).sort((a, b) => b.score - a.score);

  return ranked[0]?.score > 0 ? ranked[0] : null;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function formatPosted(daysAgo) {
  if (daysAgo <= 0) return 'Today';
  if (daysAgo === 1) return '1 day ago';
  if (daysAgo < 7) return `${daysAgo} days ago`;

  const weeks = Math.floor(daysAgo / 7);
  return `${weeks} week${weeks === 1 ? '' : 's'} ago`;
}

function getPostedDaysAgo(postedAt) {
  const posted = postedAt ? new Date(postedAt).getTime() : Date.now();
  const diff = Math.max(0, Date.now() - posted);
  return Math.floor(diff / (24 * 60 * 60 * 1000));
}

function getPostedHoursAgo(postedAt) {
  const posted = postedAt ? new Date(postedAt).getTime() : Date.now();
  const diff = Math.max(0, Date.now() - posted);
  return Math.floor(diff / (60 * 60 * 1000));
}

function formatRelativeTime(postedAt) {
  const timestamp = postedAt ? new Date(postedAt).getTime() : Date.now();
  const diffMs = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diffMs / (60 * 1000));

  if (minutes <= 1) return '1 min ago';
  if (minutes < 60) return `${minutes} mins ago`;

  const hours = Math.floor(minutes / 60);
  if (hours === 1) return '1 hour ago';
  if (hours < 24) return `${hours} hours ago`;

  return formatPosted(Math.floor(hours / 24));
}

function formatSourcePostedLabel(job) {
  const postedLabel = String(job.postedLabel || '').trim();
  if (postedLabel) return postedLabel;

  if (job.source === 'Unstop' && job.postedAt) {
    return new Date(job.postedAt).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  return formatRelativeTime(job.postedAt);
}

function resolveJobSource(job) {
  return String(job?.source || '').toLowerCase();
}

function getPlatformName(job) {
  const source = resolveJobSource(job);
  return PLATFORM_NAME_MAP[source] || String(job?.source || 'Unknown Platform');
}

function parseExperienceRange(experience = '') {
  const normalized = normalizeTerm(experience);
  if (!normalized) return { min: 0, max: 2, known: false };

  const range = normalized.match(/(\d+)\s*[-to]+\s*(\d+)/i);
  if (range) {
    const min = Number(range[1]);
    const max = Number(range[2]);
    return { min, max: Math.max(min, max), known: true };
  }

  const plus = normalized.match(/(\d+)\s*\+\s*(?:years|year|yrs|yr)?/i);
  if (plus) {
    const min = Number(plus[1]);
    return { min, max: min + 3, known: true };
  }

  const single = normalized.match(/(\d+)\s*(?:years|year|yrs|yr)/i);
  if (single) {
    const year = Number(single[1]);
    return { min: year, max: year + 1, known: true };
  }

  if (/fresher|entry|intern|student|graduate/.test(normalized)) {
    return { min: 0, max: 1, known: true };
  }

  return { min: 0, max: 2, known: false };
}

function estimateUserExperienceYears(user, latestResume) {
  const signalText = normalizeTerm(
    [
      user?.careerGoal || '',
      user?.bio || '',
      ...(user?.skills || []),
      latestResume?.rawText ? String(latestResume.rawText).slice(0, 2000) : '',
    ].join(' ')
  );

  if (/senior|lead|manager|architect|principal/.test(signalText)) return 6;
  if (/mid level|intermediate/.test(signalText)) return 3;
  if (/fresher|entry level|student|intern|graduate/.test(signalText)) return 0;

  return 1;
}

function calculateExperienceMatchScore(jobExperience = '', userExperienceYears = 0) {
  const range = parseExperienceRange(jobExperience);
  if (!range.known) return 70;

  if (userExperienceYears >= range.min && userExperienceYears <= range.max) return 100;
  if (userExperienceYears < range.min) {
    const diff = range.min - userExperienceYears;
    return clamp(100 - diff * 20, 30, 95);
  }

  const diff = userExperienceYears - range.max;
  return clamp(95 - diff * 12, 40, 95);
}

function calculateLocationMatchScore(jobLocation = '', userLocation = '') {
  const jobLoc = normalizeTerm(jobLocation);
  const userLoc = normalizeTerm(userLocation);

  if (!jobLoc) return 60;
  if (jobLoc.includes('remote') || jobLoc.includes('work from home') || jobLoc.includes('wfh')) return 100;
  if (!userLoc) return 65;
  if (jobLoc.includes(userLoc) || userLoc.includes(jobLoc)) return 100;

  const jobTokens = jobLoc.split(' ');
  const userTokens = userLoc.split(' ');
  const overlap = overlapRatio(userTokens, jobTokens);

  return clamp(Math.round(overlap * 100), 30, 95);
}

async function getRecentInterviewPerformanceScore(userId) {
  const recentInterviews = await Interview.find({ user: userId, status: 'completed' })
    .sort({ createdAt: -1 })
    .limit(5)
    .select('scores.overall')
    .lean();

  if (!recentInterviews.length) {
    return {
      score: 60,
      basedOn: 0,
    };
  }

  const validScores = recentInterviews
    .map((interview) => Number(interview?.scores?.overall || 0))
    .filter((value) => Number.isFinite(value) && value > 0);

  if (!validScores.length) {
    return {
      score: 60,
      basedOn: 0,
    };
  }

  const avg = Math.round(validScores.reduce((sum, value) => sum + value, 0) / validScores.length);
  return {
    score: clamp(avg, 40, 100),
    basedOn: validScores.length,
  };
}

function isValidSourceLink(job) {
  const source = resolveJobSource(job);
  const link = String(job?.link || '').trim();
  if (!VALID_JOB_SOURCES.has(source) || !/^https?:\/\//i.test(link)) return false;

  try {
    const hostname = new URL(link).hostname.toLowerCase();
    if (source === 'internshala') return hostname.includes('internshala.com');
    if (source === 'unstop') return hostname.includes('unstop.com');
    if (source === 'adzuna') return hostname.includes('adzuna.');
    if (source === 'usajobs') return hostname.includes('usajobs.gov') || hostname.includes('opm.gov');
    if (source === 'jooble') return hostname.includes('jooble.');
    return false;
  } catch {
    return false;
  }
}

function hasUsefulSignalMatch(job, context) {
  if (!context.hasSignals) return true;

  const skillHits = (job.matchedSkills || []).length;
  const profileHits = (job.profileMatchedSkills || []).length;
  const resumeHits = (job.resumeMatchedSkills || []).length;
  const fieldMatch = job.field && context.targetProfile?.primaryFieldLabel && job.field === context.targetProfile.primaryFieldLabel;

  return skillHits >= MIN_SKILL_HITS_WITH_SIGNALS || profileHits > 0 || resumeHits > 0 || fieldMatch;
}

function isValidatedJob(job, context) {
  if (!isValidSourceLink(job)) return false;
  if (!job.title || !job.company) return false;
  if (!job.postedAt || Number.isNaN(new Date(job.postedAt).getTime())) return false;
  if (context.hasSignals && job.match < MIN_VALIDATED_MATCH_SCORE) return false;
  return hasUsefulSignalMatch(job, context);
}

function getLogoColor(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return logoPalette[Math.abs(hash) % logoPalette.length];
}

function normalizeJobDocument(job) {
  const skills = uniqueStrings(job.skillsRequired || []);
  const tags = uniqueStrings(job.tags || []);
  const cleanDescription = cleanDescriptionText(job.description || '');
  const postedDaysAgo = getPostedDaysAgo(job.postedAt || job.createdAt);
  const fieldProfile = inferFieldFromText(
    [job.title, cleanDescription, ...(job.tags || []), ...(job.skillsRequired || [])].join(' ')
  );

  // Format platform attribution: Show ONLY the real platform where job is posted
  // NEVER show aggregator names like "Jooble" or "Adzuna"
  let sourceAttribution = '';
  
  if (job.isDemoData) {
    sourceAttribution = 'Demo Data';
  } else if (job.originalPlatform && String(job.originalPlatform).trim()) {
    // Always prefer originalPlatform if it exists (LinkedIn, Internshala, etc.)
    sourceAttribution = String(job.originalPlatform).trim();
  } else {
    // Only use getPlatformName for direct scrapers (not aggregators)
    const source = String(job.source || '').toLowerCase().trim();
    const aggregators = new Set(['jooble', 'adzuna', 'usajobs']);
    
    if (!aggregators.has(source)) {
      // For direct sources (Internshala, Unstop), use the platform name
      sourceAttribution = getPlatformName(job);
    }
    // For aggregators without originalPlatform set, don't show platform chip
  }

  // Handle applicant counts: Only show real numbers > 0, otherwise null/not disclosed
  const realApplicantsCount = Number.isFinite(Number(job.applicantsCount)) && Number(job.applicantsCount) > 0 
    ? Number(job.applicantsCount) 
    : null;

  return {
    id: String(job._id),
    company: job.company,
    title: job.title,
    location: job.location || 'Remote',
    salary: job.salary || 'Not disclosed',
    postedDaysAgo,
    type: job.type || 'Internship',
    experience: job.experience || '0-2 years',
    logoColor: getLogoColor(`${job.company}${job.title}`),
    category: fieldProfile?.key?.toUpperCase().replace(/-/g, '_') || 'GENERAL',
    field: fieldProfile?.label || 'General',
    sector: fieldProfile?.sector || 'General',
    skills,
    tags,
    desc: cleanDescription || 'No description provided.',
    dedupeKey: job.dedupeKey || buildJobDedupeKey(job),
    source: job.source,
    platformName: sourceAttribution,
    originalPlatform: job.originalPlatform || '',
    aggregator: job.aggregator || '',
    isDemoData: Boolean(job.isDemoData),
    link: job.link || '',
    postedAt: job.postedAt || job.createdAt,
    postedLabel: job.postedLabel || '',
    applicantsCount: realApplicantsCount,
  };
}

function buildResumeSignals(latestResume, availableSkills) {
  if (!latestResume) {
    return {
      resumeSkills: [],
      resumeKeywords: [],
      resumeCategories: [],
      latestResumeSummary: null,
    };
  }

  const normalizedRawText = ` ${normalizeTerm(latestResume.rawText || '')} `;
  const rawTextSkills = availableSkills.filter((skill) =>
    normalizedRawText.includes(` ${normalizeTerm(skill)} `)
  );

  const resumeKeywords = uniqueStrings([
    ...(latestResume.keywords?.found || []),
    ...rawTextSkills,
  ]);

  const resumeCategories = uniqueStrings([
    ...(latestResume.topCategories || []).map((item) => item.category),
    latestResume.category,
  ]);

  return {
    resumeSkills: rawTextSkills,
    resumeKeywords,
    resumeCategories,
    latestResumeSummary: {
      fileName: latestResume.fileName,
      overallScore: latestResume.overallScore,
      atsCompatibility: latestResume.atsCompatibility,
      category: resumeCategories[0] || '',
      createdAt: latestResume.createdAt,
    },
  };
}

function inferTargetProfile(user, latestResume, resumeSignals) {
  const signalText = [
    user?.careerGoal || '',
    user?.bio || '',
    ...(user?.skills || []),
    ...(resumeSignals?.resumeKeywords || []),
    ...(resumeSignals?.resumeCategories || []),
    latestResume?.category || '',
    latestResume?.rawText ? String(latestResume.rawText).slice(0, 4000) : '',
  ].join(' ');

  const ranked = FIELD_PROFILES.map((profile) => ({
    ...profile,
    score: scoreProfileFit(signalText, profile.include),
  })).sort((a, b) => b.score - a.score);

  const primary = ranked[0];
  const secondary = ranked[1];

  return {
    primaryFieldKey: primary?.score > 0 ? primary.key : '',
    primaryFieldLabel: primary?.score > 0 ? primary.label : '',
    primarySector: primary?.score > 0 ? primary.sector : '',
    confidence: primary?.score || 0,
    secondaryFieldLabel: secondary?.score > 1 ? secondary.label : '',
    signalText,
  };
}

function scoreNormalizedJobQuality(job) {
  const postedAt = job.postedAt ? new Date(job.postedAt).getTime() : 0;
  const descriptionWeight = Math.min(5, Math.floor((job.desc || '').length / 120));
  const sourceWeight = job.source === 'Fallback' ? 0 : 2;

  return postedAt + job.skills.length * 100 + descriptionWeight * 25 + (job.link ? 20 : 0) + sourceWeight;
}

function dedupeNormalizedJobs(jobs) {
  const map = new Map();

  jobs.forEach((job) => {
    const key = job.dedupeKey || buildJobDedupeKey(job) || job.id;
    const existing = map.get(key);

    if (!existing || scoreNormalizedJobQuality(job) > scoreNormalizedJobQuality(existing)) {
      map.set(key, job);
    }
  });

  return Array.from(map.values());
}

function shouldKeepJobForTarget(job, context) {
  if (!context.targetProfile?.primaryFieldKey || context.targetProfile.confidence < 2) return true;
  if (!job.field || job.field === 'General') return true;
  if (job.category === context.targetProfile.primaryFieldKey.toUpperCase().replace(/-/g, '_')) return true;
  if (context.goalTokens.length && overlapRatio(context.goalTokens, tokenize(`${job.title} ${job.field} ${job.sector}`)) >= 0.2) {
    return true;
  }
  return false;
}

function buildJobMatch(job, context) {
  const matchedSkills = job.skills.filter((skill) =>
    context.combinedSkills.some((candidate) => termsMatch(candidate, skill))
  );
  const profileMatchedSkills = job.skills.filter((skill) =>
    context.profileSkills.some((candidate) => termsMatch(candidate, skill))
  );
  const resumeMatchedSkills = job.skills.filter((skill) =>
    context.resumeSkills.some((candidate) => termsMatch(candidate, skill))
  );
  const missingSkills = job.skills.filter(
    (skill) => !matchedSkills.some((matched) => termsMatch(matched, skill))
  );

  const jobTokens = tokenize(`${job.title} ${job.tags.join(' ')}`);
  const goalScore = Math.round(overlapRatio(context.goalTokens, jobTokens) * 100);
  const roleAligned = goalScore >= 25;

  const resumeKeywordMatches = uniqueStrings(
    [...job.tags, ...job.skills].filter((term) =>
      context.resumeKeywords.some((keyword) => termsMatch(keyword, term))
    )
  );
  const resumeKeywordScore = context.resumeKeywords.length
    ? Math.min(100, Math.round((resumeKeywordMatches.length / Math.max(job.tags.length, 3)) * 100))
    : 0;

  const categoryMatched = context.resumeCategories.some((category) => termsMatch(category, job.category));
  const targetFieldMatched =
    context.targetProfile?.primaryFieldKey &&
    job.category === context.targetProfile.primaryFieldKey.toUpperCase().replace(/-/g, '_');

  const skillCoverageScore = job.skills.length
    ? Math.round((matchedSkills.length / job.skills.length) * 100)
    : (context.hasSignals ? 0 : 65);
  const profileSignalScore = context.profileSkills.length
    ? Math.min(100, Math.round((profileMatchedSkills.length / Math.max(job.skills.length || 1, 1)) * 100))
    : 0;
  const freshnessScore = Math.max(25, 100 - job.postedDaysAgo * 7);
  const absoluteSkillBoost = Math.min(18, matchedSkills.length * 6);
  const missingSkillPenalty = job.skills.length ? Math.min(16, missingSkills.length * 3) : 0;
  const sectorPenalty =
    context.targetProfile?.confidence >= 2 && !targetFieldMatched && job.field !== 'General' ? 30 : 0;

  let match = Math.round(
    skillCoverageScore * 0.42 +
      goalScore * 0.18 +
      resumeKeywordScore * 0.14 +
      freshnessScore * 0.16 +
      profileSignalScore * 0.1
  );
  match += absoluteSkillBoost;
  match -= missingSkillPenalty;
  match -= sectorPenalty;

  if (categoryMatched) {
    match = Math.min(100, match + 8);
  }

  if (targetFieldMatched) {
    match = Math.min(100, match + 16);
  }

  if (roleAligned) {
    match = Math.min(100, match + 6);
  }

  if (!context.hasSignals) {
    const trendingDepthScore = Math.min(100, job.skills.length * 18);
    const sourceQualityScore = job.source === 'Fallback' ? 60 : 75;
    match = clamp(
      Math.round(freshnessScore * 0.65 + trendingDepthScore * 0.2 + sourceQualityScore * 0.15),
      55,
      96
    );
  }

  const whyMatched = [];
  if (!context.hasSignals) {
    whyMatched.push('Trending active role from the latest job refresh while we learn your profile.');
    if (job.skills.length) {
      whyMatched.push(`Starter-friendly stack includes ${job.skills.slice(0, 3).join(', ')}.`);
    }
  } else if (matchedSkills.length) {
    whyMatched.push(`${matchedSkills.length} of ${job.skills.length} required skills match your profile or resume.`);
  }
  if (targetFieldMatched && context.targetProfile?.primaryFieldLabel) {
    whyMatched.unshift(`Targeted to your likely field: ${context.targetProfile.primaryFieldLabel}.`);
  }
  if (roleAligned && context.careerGoal) {
    whyMatched.push(`The role aligns with your stated goal: ${context.careerGoal}.`);
  }
  if (resumeKeywordMatches.length) {
    whyMatched.push(`Resume signals overlap with ${resumeKeywordMatches.slice(0, 3).join(', ')}.`);
  }
  if (categoryMatched && context.resumeCategories[0]) {
    whyMatched.push(`Your latest resume category points toward ${context.resumeCategories[0].toLowerCase().replace(/-/g, ' ')} roles.`);
  }
  if (!whyMatched.length) {
    whyMatched.push('This role is included as a broader fit while stronger resume signals are gathered.');
  }

  const experienceMatchScore = calculateExperienceMatchScore(job.experience, context.userExperienceYears);
  const locationMatchScore = calculateLocationMatchScore(job.location, context.userLocation);
  const interviewScore = context.interviewPerformanceScore;
  const weightedMatchScore = Math.round(
    skillCoverageScore * SCORE_WEIGHT_SKILL +
      experienceMatchScore * SCORE_WEIGHT_EXPERIENCE +
      locationMatchScore * SCORE_WEIGHT_LOCATION +
      interviewScore * SCORE_WEIGHT_INTERVIEW
  );

  const finalScore = clamp(Math.round(weightedMatchScore * 0.7 + match * 0.3), 0, 100);

  return {
    ...job,
    logo: job.company.substring(0, 2).toUpperCase(),
    posted: formatPosted(job.postedDaysAgo),
    postedRelative: formatSourcePostedLabel(job),
    postedHoursAgo: getPostedHoursAgo(job.postedAt),
    isFresh24h: getPostedHoursAgo(job.postedAt) <= PRIORITY_WINDOW_HOURS,
    applicantsCount: Number.isFinite(Number(job.applicantsCount)) ? Number(job.applicantsCount) : null,
    match: finalScore,
    scoreBreakdown: {
      weightedMatchScore,
      skillMatchScore: skillCoverageScore,
      experienceMatchScore,
      locationMatchScore,
      interviewScore,
      contextualScore: clamp(match, 0, 100),
    },
    matchedSkills,
    missingSkills,
    profileMatchedSkills: uniqueStrings(profileMatchedSkills),
    resumeMatchedSkills: uniqueStrings(resumeMatchedSkills),
    resumeKeywordMatches,
    whyMatched,
    validated: isValidatedJob({
      ...job,
      matchedSkills,
      profileMatchedSkills,
      resumeMatchedSkills,
      field: job.field,
      match,
    }, context),
  };
}

// @desc    Get matched jobs for user
// @route   GET /api/jobs
// @access  Private
exports.getJobs = async (req, res) => {
  try {
    const parsedLimit = Number.parseInt(String(req.query.limit || ''), 10);
    const responseLimit = Number.isFinite(parsedLimit)
      ? clamp(parsedLimit, 1, JOB_QUERY_LIMIT_MAX)
      : JOB_QUERY_LIMIT_DEFAULT;

    const staleCutoff = new Date(Date.now() - MAX_JOB_AGE_DAYS * DAY_MS);
    const [user, latestResume, interviewPerformance] = await Promise.all([
      User.findById(req.user.id),
      Resume.findOne({ user: req.user.id }).sort({ createdAt: -1 }),
      getRecentInterviewPerformanceScore(req.user.id),
    ]);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    let dbJobs = await Job.find({ isActive: true, postedAt: { $gte: staleCutoff } })
      .sort({ postedAt: -1, createdAt: -1 })
      .limit(500)
      .lean();

    if (!dbJobs.length || dbJobs.length < MIN_PERSONALIZED_RESULTS) {
      await refreshJobsCache('on-demand');
      dbJobs = await Job.find({ isActive: true, postedAt: { $gte: staleCutoff } })
        .sort({ postedAt: -1, createdAt: -1 })
        .limit(500)
        .lean();
    }

    const normalizedJobs = dedupeNormalizedJobs(dbJobs.map(normalizeJobDocument));
    const availableSkills = uniqueStrings(normalizedJobs.flatMap((job) => job.skills));

    const profileSkills = uniqueStrings(user.skills || []);
    const careerGoal = user.careerGoal || '';
    const goalTokens = tokenize(careerGoal);

    const resumeSignals = buildResumeSignals(latestResume, availableSkills);
    const combinedSkills = uniqueStrings([...profileSkills, ...resumeSignals.resumeKeywords]);
    const targetProfile = inferTargetProfile(user, latestResume, resumeSignals);
    const search = (req.query.search || '').toLowerCase();
    const recentHours = Math.max(1, Number.parseInt(String(req.query.recentHours || '48'), 10) || 48);
    const sourceFilter = String(req.query.sources || '')
      .split(',')
      .map((source) => normalizeTerm(source))
      .filter(Boolean);

    const context = {
      profileSkills,
      combinedSkills,
      resumeSkills: resumeSignals.resumeSkills,
      resumeKeywords: resumeSignals.resumeKeywords,
      resumeCategories: resumeSignals.resumeCategories,
      goalTokens,
      careerGoal,
      targetProfile,
      hasSignals: Boolean(profileSkills.length || resumeSignals.resumeKeywords.length || careerGoal),
      userLocation: user.location || '',
      userExperienceYears: estimateUserExperienceYears(user, latestResume),
      interviewPerformanceScore: interviewPerformance.score,
    };

    const allMatchedJobs = normalizedJobs.map((job) => buildJobMatch(job, context));
    let jobs = allMatchedJobs.filter((job) => shouldKeepJobForTarget(job, context));

    if (!jobs.length) {
      jobs = allMatchedJobs;
    }

    if (search) {
      jobs = jobs.filter((job) => {
        const searchable = [
          job.title,
          job.company,
          job.location,
          job.type,
          ...job.skills,
          ...job.tags,
          ...job.whyMatched,
        ]
          .join(' ')
          .toLowerCase();

        return searchable.includes(search);
      });
    }

    if (sourceFilter.length) {
      const allowedSources = new Set(sourceFilter);
      jobs = jobs.filter((job) => allowedSources.has(normalizeTerm(job.source)));
    }

    jobs = jobs.filter((job) => job.postedHoursAgo <= recentHours);

    jobs = jobs.filter((job) => job.validated);

    // Never return an empty list solely because strict validation filtered all jobs.
    if (!jobs.length) {
      jobs = allMatchedJobs
        .sort((a, b) => {
          if (b.match !== a.match) return b.match - a.match;
          return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
        })
        .slice(0, Math.max(MIN_PERSONALIZED_RESULTS, responseLimit));
    }

    jobs.sort((a, b) => {
      if (b.match !== a.match) return b.match - a.match;
      return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
    });

    if (!search && context.hasSignals && jobs.length < MIN_PERSONALIZED_RESULTS) {
      const existingIds = new Set(jobs.map((job) => job.id));
      const broaderPool = allMatchedJobs
        .filter((job) => !existingIds.has(job.id) && job.validated)
        .sort((a, b) => {
          if (b.match !== a.match) return b.match - a.match;
          return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
        });

      const needed = MIN_PERSONALIZED_RESULTS - jobs.length;
      jobs = [...jobs, ...broaderPool.slice(0, needed)];
    }

    const freshLowCompetitionJobs = jobs
      .filter((job) => job.postedHoursAgo <= PRIORITY_WINDOW_HOURS)
      .sort((a, b) => {
        const aApplicants = Number.isFinite(a.applicantsCount) ? a.applicantsCount : Number.MAX_SAFE_INTEGER;
        const bApplicants = Number.isFinite(b.applicantsCount) ? b.applicantsCount : Number.MAX_SAFE_INTEGER;

        if (aApplicants !== bApplicants) return aApplicants - bApplicants;
        if (b.match !== a.match) return b.match - a.match;
        return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
      });

    const nonPriorityJobs = jobs
      .filter((job) => job.postedHoursAgo > PRIORITY_WINDOW_HOURS)
      .sort((a, b) => {
        if (b.match !== a.match) return b.match - a.match;
        return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
      });

    const prioritizedJobs = freshLowCompetitionJobs.length >= MIN_PRIORITY_RESULTS
      ? freshLowCompetitionJobs
      : [...freshLowCompetitionJobs, ...nonPriorityJobs];

    const totalMatches = prioritizedJobs.length;
    
    // Get applied job IDs for marking isApplied status
    const appliedJobIds = new Set(
      user.appliedJobs ? user.appliedJobs.map((app) => String(app.jobId)) : []
    );
    
    // Add isApplied status to each job
    const jobsForResponse = prioritizedJobs.slice(0, responseLimit).map((job) => ({
      ...job,
      isApplied: appliedJobIds.has(String(job.id)),
    }));

    return res.json({
      success: true,
      jobs: jobsForResponse,
      totalMatches,
      responseLimit,
      applicationsCount: user.appliedJobs ? user.appliedJobs.length : 0,
      priorityStrategy: {
        windowHours: PRIORITY_WINDOW_HOURS,
        requestedRecentHours: recentHours,
        freshJobsCount: freshLowCompetitionJobs.length,
        minPriorityResults: MIN_PRIORITY_RESULTS,
        fallbackMixed: freshLowCompetitionJobs.length < MIN_PRIORITY_RESULTS,
      },
      matchProfile: {
        careerGoal,
        profileSkillsCount: profileSkills.length,
        profileSkills,
        resumeKeywordsCount: resumeSignals.resumeKeywords.length,
        resumeKeywords: resumeSignals.resumeKeywords,
        hasResume: Boolean(latestResume),
        latestResume: resumeSignals.latestResumeSummary,
        mode: context.hasSignals ? 'personalized' : 'trending',
        targetField: targetProfile.primaryFieldLabel,
        targetSector: targetProfile.primarySector,
        targetConfidence: targetProfile.confidence,
        secondaryField: targetProfile.secondaryFieldLabel,
        totalSignals: combinedSkills.length,
        interviewScore: interviewPerformance.score,
        interviewSamples: interviewPerformance.basedOn,
        userLocation: user.location || '',
        estimatedExperienceYears: context.userExperienceYears,
      },
    });
  } catch (error) {
    console.error('Get jobs error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Save/unsave a job
// @route   POST /api/jobs/:jobId/save
// @access  Private
exports.toggleSaveJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    const job = await Job.findOne({ _id: jobId, isActive: true }).lean();

    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    return res.json({ success: true, message: 'Job save toggled', jobId });
  } catch (error) {
    console.error('Save job error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Manually refresh job cache
// @route   POST /api/jobs/refresh
// @access  Private
exports.refreshJobs = async (_req, res) => {
  try {
    const result = await refreshJobsCache('manual-api');

    return res.json({
      success: true,
      refresh: {
        fetched: result.fetched,
        healthyScrapedCount: result.healthyScrapedCount,
        active: result.active,
        deactivated: result.deactivated,
        usedFallback: result.usedFallback,
        sourceHealth: result.sourceHealth,
        refreshedAt: result.refreshedAt,
      },
    });
  } catch (error) {
    console.error('Refresh jobs error:', error);
    return res.status(500).json({ success: false, message: 'Job refresh failed' });
  }
};

// @desc    Apply for a job
// @route   POST /api/jobs/:jobId/apply
// @access  Private
exports.applyForJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    const userId = req.user.id;

    // Check if job exists
    const job = await Job.findOne({ _id: jobId, isActive: true }).lean();
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    // Find user and check if already applied
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const alreadyApplied = user.appliedJobs.some((app) => String(app.jobId) === String(jobId));
    if (alreadyApplied) {
      return res.status(400).json({ success: false, message: 'Already applied to this job' });
    }

    // Add job to applied jobs
    user.appliedJobs.push({
      jobId,
      appliedAt: new Date(),
    });
    await user.save();

    return res.json({
      success: true,
      message: 'Successfully applied for job',
      appliedCount: user.appliedJobs.length,
    });
  } catch (error) {
    console.error('Apply for job error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Withdraw job application
// @route   POST /api/jobs/:jobId/withdraw
// @access  Private
exports.withdrawJobApplication = async (req, res) => {
  try {
    const { jobId } = req.params;
    const userId = req.user.id;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const initialLength = user.appliedJobs.length;
    user.appliedJobs = user.appliedJobs.filter((app) => String(app.jobId) !== String(jobId));

    if (user.appliedJobs.length === initialLength) {
      return res.status(400).json({ success: false, message: 'Job application not found' });
    }

    await user.save();

    return res.json({
      success: true,
      message: 'Application withdrawn',
      appliedCount: user.appliedJobs.length,
    });
  } catch (error) {
    console.error('Withdraw job application error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get job application statistics
// @route   GET /api/jobs/stats/applications
// @access  Private
exports.getApplicationStats = async (req, res) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId).lean();

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const appliedCount = user.appliedJobs ? user.appliedJobs.length : 0;
    const appliedJobIds = user.appliedJobs ? user.appliedJobs.map((app) => app.jobId) : [];

    return res.json({
      success: true,
      totalApplications: appliedCount,
      appliedJobIds,
    });
  } catch (error) {
    console.error('Get application stats error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};
