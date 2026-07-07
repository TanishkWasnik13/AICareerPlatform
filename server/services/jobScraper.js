const axios = require('axios');
const cheerio = require('cheerio');

const DEFAULT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-IN,en;q=0.9',
};

const INTERNHALA_URLS = [
  'https://internshala.com/jobs',
  'https://internshala.com/internships',
  'https://internshala.com/internships/work-from-home-internships',
];

const UNSTOP_URLS = ['https://unstop.com/internships', 'https://unstop.com/jobs'];
const ADZUNA_BASE_URL = process.env.ADZUNA_BASE_URL || 'https://api.adzuna.com/v1/api/jobs';
const ADZUNA_COUNTRY = (process.env.ADZUNA_COUNTRY || 'in').toLowerCase();
const USAJOBS_ENDPOINT = process.env.USAJOBS_ENDPOINT || 'https://data.usajobs.gov/api/search';
const JOOBLE_ENDPOINT = process.env.JOOBLE_ENDPOINT || 'https://jooble.org/api';

const SKILL_DICTIONARY = [
  { skill: 'Python', terms: ['python'] },
  { skill: 'Machine Learning', terms: ['machine learning', 'ml'] },
  { skill: 'Deep Learning', terms: ['deep learning'] },
  { skill: 'NLP', terms: ['nlp', 'natural language processing'] },
  { skill: 'TensorFlow', terms: ['tensorflow'] },
  { skill: 'PyTorch', terms: ['pytorch'] },
  { skill: 'Scikit-learn', terms: ['scikit-learn', 'scikit learn', 'sklearn'] },
  { skill: 'Pandas', terms: ['pandas'] },
  { skill: 'NumPy', terms: ['numpy'] },
  { skill: 'SQL', terms: ['sql', 'postgresql', 'mysql'] },
  { skill: 'Statistics', terms: ['statistics', 'statistical analysis'] },
  { skill: 'Accounting', terms: ['accounting', 'accounts', 'bookkeeping'] },
  { skill: 'Taxation', terms: ['taxation', 'tax', 'direct tax', 'indirect tax'] },
  { skill: 'GST', terms: ['gst', 'goods and services tax'] },
  { skill: 'Tally', terms: ['tally', 'tally erp'] },
  { skill: 'Financial Analysis', terms: ['financial analysis', 'financial modeling', 'fp&a'] },
  { skill: 'Audit', terms: ['audit', 'auditing', 'statutory audit'] },
  { skill: 'MongoDB', terms: ['mongodb', 'mongo db'] },
  { skill: 'Node.js', terms: ['node.js', 'nodejs'] },
  { skill: 'Express', terms: ['express', 'express.js'] },
  { skill: 'React', terms: ['react', 'react.js'] },
  { skill: 'Next.js', terms: ['next.js', 'nextjs'] },
  { skill: 'JavaScript', terms: ['javascript'] },
  { skill: 'TypeScript', terms: ['typescript'] },
  { skill: 'HTML', terms: ['html'] },
  { skill: 'CSS', terms: ['css'] },
  { skill: 'Java', terms: ['java'] },
  { skill: 'Spring Boot', terms: ['spring boot'] },
  { skill: 'Docker', terms: ['docker'] },
  { skill: 'Kubernetes', terms: ['kubernetes', 'k8s'] },
  { skill: 'AWS', terms: ['aws', 'amazon web services'] },
  { skill: 'Git', terms: ['git', 'github'] },
  { skill: 'REST API', terms: ['rest api', 'restful api', 'api development'] },
  { skill: 'Data Structures', terms: ['data structures', 'algorithms', 'dsa'] },
  { skill: 'C++', terms: ['c++', 'cplusplus'] },
  { skill: 'C#', terms: ['c#', 'csharp'] },
];

function normalizeText(value = '') {
  return String(value).replace(/\s+/g, ' ').trim();
}

function cleanHtmlText(value = '') {
  return normalizeText(
    String(value)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\.{3,}/g, ' ')
  );
}

function normalizeSkillText(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/node\.js/g, 'nodejs')
    .replace(/next\.js/g, 'nextjs')
    .replace(/react\.js/g, 'react')
    .replace(/express\.js/g, 'express')
    .replace(/mongo\s*db/g, 'mongodb')
    .replace(/rest\s*api/g, 'rest api')
    .replace(/c\+\+/g, 'cplusplus')
    .replace(/c#/g, 'csharp')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detect original job platform from redirect URL or link
 * Examples:
 * - linkedin.com/jobs -> LinkedIn
 * - internshala.com -> Internshala
 * - unstop.com -> Unstop
 */
function detectOriginalPlatform(url = '') {
  if (!url || typeof url !== 'string') return '';

  const urlLower = url.toLowerCase();

  // Check for major platforms (both direct and URL-based patterns)
  const platformPatterns = [
    { pattern: /linkedin\.com/i, platform: 'LinkedIn' },
    { pattern: /internshala\.com/i, platform: 'Internshala' },
    { pattern: /unstop\.com/i, platform: 'Unstop' },
    { pattern: /indeed\.com/i, platform: 'Indeed' },
    { pattern: /glassdoor\.com/i, platform: 'Glassdoor' },
    { pattern: /naukri\.com/i, platform: 'Naukri' },
    { pattern: /monster\.com/i, platform: 'Monster' },
    { pattern: /upwork\.com/i, platform: 'Upwork' },
    { pattern: /toptal\.com/i, platform: 'Toptal' },
    { pattern: /wellfound\.com|angel\.co/i, platform: 'Wellfound' },
    { pattern: /github\.com\/jobs/i, platform: 'GitHub' },
    { pattern: /ziprecruiter\.com/i, platform: 'ZipRecruiter' },
    { pattern: /careerspage\.com|careers\.company/i, platform: 'Company Career Page' },
  ];

  for (const { pattern, platform } of platformPatterns) {
    if (pattern.test(urlLower)) {
      return platform;
    }
  }

  // Fallback: extract domain name from URL
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname.toLowerCase();
    // Remove www. and get first part of domain
    const domain = hostname.replace(/^www\./, '').split('.')[0];
    
    // Don't return aggregator names or empty domains
    if (domain && !['jooble', 'adzuna', 'job', 'jobs', 'career'].includes(domain.toLowerCase())) {
      return domain.charAt(0).toUpperCase() + domain.slice(1);
    }
  } catch {
    // Ignore parsing errors
  }

  // Return empty string instead of aggregator name
  return '';
}

function unique(values = []) {
  const seen = new Set();
  const result = [];

  values.forEach((value) => {
    const clean = normalizeText(value);
    if (!clean) return;

    const key = clean.toLowerCase();
    if (seen.has(key)) return;

    seen.add(key);
    result.push(clean);
  });

  return result;
}

function parseApiDate(value, fallback = new Date()) {
  const parsed = value ? new Date(value) : fallback;
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function parseApplicantsCount(text = '') {
  const normalized = normalizeText(text).toLowerCase();
  if (!normalized) return null;

  const match = normalized.match(/(\d[\d,]*)\s*(applicants?|applied|applications?)/i);
  if (!match) return null;

  const parsed = Number.parseInt(String(match[1]).replace(/,/g, ''), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function parsePostedLabel(text = '') {
  const normalized = normalizeText(text);
  if (!normalized) return '';

  const relativeMatch = normalized.match(/(today|yesterday|\d+\s*(?:min|mins|hour|hours|day|days|week|weeks)\s+ago)/i);
  if (relativeMatch) return relativeMatch[1];

  const postedDateMatch = normalized.match(/posted\s+([a-z]{3,9}\s+\d{1,2},\s+\d{4})/i);
  if (postedDateMatch) return postedDateMatch[1];

  return '';
}

function relativeLabelToDate(label, now = new Date()) {
  const normalized = normalizeText(label).toLowerCase();
  if (!normalized) return null;

  const minutesMatch = normalized.match(/(\d+)\s*(?:min|mins)\s+ago/);
  if (minutesMatch) return new Date(now.getTime() - Number(minutesMatch[1]) * 60 * 1000);

  const hoursMatch = normalized.match(/(\d+)\s*hours?\s+ago/);
  if (hoursMatch) return new Date(now.getTime() - Number(hoursMatch[1]) * 60 * 60 * 1000);

  const daysMatch = normalized.match(/(\d+)\s*days?\s+ago/);
  if (daysMatch) return new Date(now.getTime() - Number(daysMatch[1]) * 24 * 60 * 60 * 1000);

  const weeksMatch = normalized.match(/(\d+)\s*weeks?\s+ago/);
  if (weeksMatch) return new Date(now.getTime() - Number(weeksMatch[1]) * 7 * 24 * 60 * 60 * 1000);

  if (normalized === 'today') return new Date(now);
  if (normalized === 'yesterday') return new Date(now.getTime() - 24 * 60 * 60 * 1000);

  return null;
}

function inferSkills(...sources) {
  const combined = ` ${normalizeSkillText(sources.filter(Boolean).join(' '))} `;

  return SKILL_DICTIONARY.filter(({ terms }) =>
    terms.some((term) => combined.includes(` ${normalizeSkillText(term)} `))
  ).map(({ skill }) => skill);
}

function buildSourceId(source, title, company, link, index = 0) {
  const seed = [source, title, company, link, index].join('|').toLowerCase();
  return seed.replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 200);
}

function absoluteUrl(base, href = '') {
  try {
    return new URL(href, base).toString();
  } catch {
    return href || '';
  }
}

async function fetchPage(url) {
  const { data } = await axios.get(url, { timeout: 15000, headers: DEFAULT_HEADERS });
  return data;
}

function normalizeApiLocation(location = '') {
  const clean = normalizeText(location);
  return clean || 'Remote';
}

function normalizeApiSalary(minValue, maxValue, currency = '') {
  const min = Number(minValue);
  const max = Number(maxValue);
  const prefix = normalizeText(currency);

  if (Number.isFinite(min) && Number.isFinite(max)) {
    return `${prefix ? `${prefix} ` : ''}${Math.round(min)} - ${Math.round(max)}`.trim();
  }

  if (Number.isFinite(min)) {
    return `${prefix ? `${prefix} ` : ''}${Math.round(min)}+`.trim();
  }

  if (Number.isFinite(max)) {
    return `${prefix ? `${prefix} ` : ''}Up to ${Math.round(max)}`.trim();
  }

  return 'Not disclosed';
}

async function fetchInternshalaJobs() {
  const jobs = [];

  for (const url of INTERNHALA_URLS) {
    try {
      const data = await fetchPage(url);
      if (!data) {
        console.warn(`[internshala] Empty response from ${url}`);
        continue;
      }

      const $ = cheerio.load(data);
      
      // Try multiple selector patterns for robustness
      const selectors = [
        '.individual_internship, .individual_job, .internship_meta',
        '.job-box, .internship-box, [class*="individual_"]',
        'div[class*="internship"], div[class*="job"]',
      ];

      let cardsFound = false;
      for (const selector of selectors) {
        const cards = $(selector);
        if (cards.length > 0) {
          cardsFound = true;
          
          cards.each((index, element) => {
            try {
              const root = $(element);

              const title =
                normalizeText(root.find('.profile h3, .profile').first().text()) ||
                normalizeText(root.find('h3').first().text()) ||
                normalizeText(root.find('[class*="title"]').first().text());

              if (!title) return;

              const company =
                normalizeText(root.find('.company_name a, .company_name').first().text()) ||
                normalizeText(root.find('[class*="company"]').first().text()) ||
                'Unknown Company';

              const location =
                normalizeText(root.find('.locations a, .location_link').first().text()) ||
                normalizeText(root.find('[class*="location"]').first().text()) ||
                'Remote';

              const stipend =
                normalizeText(root.find('.stipend').first().text()) ||
                normalizeText(root.find("[class*='salary']").first().text()) ||
                'Not disclosed';

              const details = normalizeText(root.text());
              const anchor = root.find("a[href*='/job/'], a[href*='/internship/']").first();
              const link = absoluteUrl(url, anchor.attr('href')) || '';
              const skills = inferSkills(title, details);
              const applicantsCount = parseApplicantsCount(details);
              const postedLabel = parsePostedLabel(details);
              const postedAt = relativeLabelToDate(postedLabel) || new Date();

              if (!title || !link) return;

              jobs.push({
                source: 'Internshala',
                sourceId: buildSourceId('internshala', title, company, link, `${url}-${index}`),
                title,
                company,
                location,
                type: /intern/i.test(details) ? 'Internship' : 'Job',
                experience: '0-2 years',
                salary: stipend,
                postedLabel,
                applicantsCount,
                description: details.slice(0, 450),
                tags: unique([
                  'internshala',
                  'student-friendly',
                  ...tokenizeForTags(title),
                  ...(skills.slice(0, 2) || []),
                ]),
                skillsRequired: skills,
                link,
                postedAt,
                originalPlatform: 'Internshala',
              });
            } catch (itemError) {
              console.warn(`[internshala] Error parsing job item: ${itemError.message}`);
            }
          });
          break;
        }
      }

      if (!cardsFound) {
        console.warn(`[internshala] No job cards found using selectors from ${url}`);
      }
    } catch (urlError) {
      console.error(`[internshala] Error fetching ${url}:`, urlError.message);
    }
  }

  console.log(`[internshala] Fetched ${jobs.length} jobs from Internshala`);
  return uniqueBySourceId(jobs);
}

async function fetchUnstopJobs() {
  const jobs = [];

  for (const url of UNSTOP_URLS) {
    try {
      const data = await fetchPage(url);
      if (!data) {
        console.warn(`[unstop] Empty response from ${url}`);
        continue;
      }

      const $ = cheerio.load(data);

      // Try to find JSON-LD structured data
      let jsonLdFound = false;

      $('script[type="application/ld+json"]').each((index, element) => {
        const raw = normalizeText($(element).html());
        if (!raw) return;

        try {
          const parsed = JSON.parse(raw);
          const list = Array.isArray(parsed) ? parsed : [parsed];

          list.forEach((entry, itemIndex) => {
            try {
              if (!entry || !entry.title) return;

              const title = normalizeText(entry.title);
              const company = normalizeText(entry.hiringOrganization?.name || 'Unknown Company');
              const location = normalizeText(entry.jobLocation?.address?.addressLocality || 'Remote');
              const link = normalizeText(entry.url || '');
              const description = cleanHtmlText(entry.description || '');
              const skills = inferSkills(title, description);
              const applicantsCount = parseApplicantsCount(description);
              const postedLabel = entry.datePosted
                ? new Date(entry.datePosted).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                : parsePostedLabel(description);

              if (!title || !link) return;
              jsonLdFound = true;

              jobs.push({
                source: 'Unstop',
                sourceId: buildSourceId('unstop', title, company, link, `${url}-${index}-${itemIndex}`),
                title,
                company,
                location,
                type: /intern/i.test(title) ? 'Internship' : 'Job',
                experience: '0-2 years',
                salary: normalizeText(entry.baseSalary?.value?.value || 'Not disclosed'),
                postedLabel,
                applicantsCount,
                description: description.slice(0, 450),
                tags: unique([
                  'unstop',
                  'student-friendly',
                  ...tokenizeForTags(title),
                  ...(skills.slice(0, 2) || []),
                ]),
                skillsRequired: skills,
                link,
                postedAt: entry.datePosted
                  ? new Date(entry.datePosted)
                  : relativeLabelToDate(postedLabel) || new Date(),
                originalPlatform: 'Unstop',
              });
            } catch (itemError) {
              console.warn(`[unstop] Error parsing JSON-LD item: ${itemError.message}`);
            }
          });
        } catch (parseError) {
          console.warn(`[unstop] Error parsing JSON-LD: ${parseError.message}`);
        }
      });

      if (!jsonLdFound) {
        console.warn(`[unstop] No JSON-LD structured data found in ${url}`);
      }
    } catch (urlError) {
      console.error(`[unstop] Error fetching ${url}:`, urlError.message);
    }
  }

  console.log(`[unstop] Fetched ${jobs.length} jobs from Unstop`);
  return uniqueBySourceId(jobs);
}

async function fetchAdzunaJobs() {
  const appId = String(process.env.ADZUNA_APP_ID || '').trim();
  const appKey = String(process.env.ADZUNA_APP_KEY || '').trim();

  if (!appId || !appKey) {
    console.warn('[adzuna] Missing credentials (ADZUNA_APP_ID or ADZUNA_APP_KEY)');
    return [];
  }

  const pages = Math.max(1, Number(process.env.ADZUNA_PAGES || 2));
  const resultsPerPage = Math.min(50, Math.max(10, Number(process.env.ADZUNA_RESULTS_PER_PAGE || 25)));
  const daysAgo = Math.max(1, Number(process.env.JOB_API_DAYS_AGO || 2));
  const now = new Date();
  const jobs = [];

  for (let page = 1; page <= pages; page += 1) {
    try {
      const url = `${ADZUNA_BASE_URL}/${ADZUNA_COUNTRY}/search/${page}`;
      const { data } = await axios.get(url, {
        timeout: 20000,
        params: {
          app_id: appId,
          app_key: appKey,
          results_per_page: resultsPerPage,
          max_days_old: daysAgo,
          sort_by: 'date',
        },
        headers: {
          Accept: 'application/json',
        },
      });

      const results = Array.isArray(data?.results) ? data.results : [];
      console.log(`[adzuna] Page ${page}: Found ${results.length} jobs`);

      results.forEach((entry, index) => {
        try {
          const title = normalizeText(entry?.title || '');
          if (!title) return;

          const company = normalizeText(entry?.company?.display_name || 'Unknown Company');
          const description = cleanHtmlText(entry?.description || '');
          const link = normalizeText(entry?.redirect_url || '');
          const location = normalizeApiLocation(
            entry?.location?.display_name || entry?.location?.area?.join(', ')
          );
          const salary = normalizeApiSalary(
            entry?.salary_min,
            entry?.salary_max,
            entry?.salary_currency || ''
          );
          const postedAt = parseApiDate(entry?.created, now);
          const postedLabel = formatRelativeDateLabel(postedAt, now);
          const skills = inferSkills(title, description, `${entry?.category?.label || ''} ${location}`);
          const originalPlatform = detectOriginalPlatform(link);

          if (!link) return;

          jobs.push({
            source: 'Adzuna',
            sourceId: buildSourceId('adzuna', title, company, link, `${page}-${index}`),
            title,
            company,
            location,
            type: /intern/i.test(title) ? 'Internship' : 'Job',
            experience: inferExperienceFromText(title, description),
            salary,
            postedLabel,
            applicantsCount: null,
            description: description.slice(0, 700),
            tags: unique([
              'adzuna',
              ...tokenizeForTags(title),
              ...tokenizeForTags(entry?.category?.label || ''),
              ...(skills.slice(0, 2) || []),
            ]),
            skillsRequired: skills,
            link,
            postedAt,
            originalPlatform,
            aggregator: 'Adzuna',
          });
        } catch (itemError) {
          console.warn(`[adzuna] Error parsing job item: ${itemError.message}`);
        }
      });
    } catch (pageError) {
      console.error(`[adzuna] Error fetching page ${page}:`, pageError.message);
      if (page === 1) {
        // If first page fails, stop trying other pages
        break;
      }
    }
  }

  console.log(`[adzuna] Fetched ${jobs.length} jobs total from Adzuna`);
  return uniqueBySourceId(jobs);
}

async function fetchUsaJobs() {
  const userAgent = String(process.env.USAJOBS_USER_AGENT || '').trim();
  const authKey = String(process.env.USAJOBS_AUTH_KEY || '').trim();

  if (!userAgent || !authKey) {
    console.warn('[usajobs] Missing credentials (USAJOBS_USER_AGENT or USAJOBS_AUTH_KEY)');
    return [];
  }

  const pageSize = Math.min(100, Math.max(10, Number(process.env.USAJOBS_RESULTS_PER_PAGE || 50)));
  const now = new Date();

  try {
    const { data } = await axios.get(USAJOBS_ENDPOINT, {
      timeout: 20000,
      params: {
        ResultsPerPage: pageSize,
        SortField: 'OpenDate',
        SortDirection: 'Desc',
      },
      headers: {
        Host: 'data.usajobs.gov',
        'User-Agent': userAgent,
        AuthorizationKey: authKey,
        Accept: 'application/json',
      },
    });

    const jobs = [];
    const items = data?.SearchResult?.SearchResultItems;

    (Array.isArray(items) ? items : []).forEach((item, index) => {
      try {
        const descriptor = item?.MatchedObjectDescriptor || {};
        const title = normalizeText(descriptor.PositionTitle || '');
        if (!title) return;

        const company = normalizeText(descriptor.OrganizationName || 'US Government');
        const description = cleanHtmlText(descriptor.UserArea?.Details?.JobSummary || '');
        const link = normalizeText(descriptor.PositionURI || '');
        const locations = Array.isArray(descriptor.PositionLocationDisplay)
          ? descriptor.PositionLocationDisplay
          : [descriptor.PositionLocationDisplay || ''];
        const location = normalizeApiLocation(locations.filter(Boolean).join(' | '));
        const salary = normalizeApiSalary(
          descriptor.PositionRemuneration?.[0]?.MinimumRange,
          descriptor.PositionRemuneration?.[0]?.MaximumRange,
          descriptor.PositionRemuneration?.[0]?.RateIntervalCode || ''
        );
        const postedAt = parseApiDate(descriptor.PublicationStartDate, now);
        const postedLabel = formatRelativeDateLabel(postedAt, now);
        const skills = inferSkills(title, description);

        if (!link) return;

        jobs.push({
          source: 'USAJobs',
          sourceId: buildSourceId('usajobs', title, company, link, `${index}`),
          title,
          company,
          location,
          type: /intern|student/i.test(title) ? 'Internship' : 'Job',
          experience: inferExperienceFromText(title, description),
          salary,
          postedLabel,
          applicantsCount: null,
          description: description.slice(0, 700),
          tags: unique(['usajobs', ...tokenizeForTags(title), ...(skills.slice(0, 2) || [])]),
          skillsRequired: skills,
          link,
          postedAt,
          originalPlatform: 'USAJobs',
        });
      } catch (itemError) {
        console.warn(`[usajobs] Error parsing job item: ${itemError.message}`);
      }
    });

    console.log(`[usajobs] Fetched ${jobs.length} jobs from USAJobs`);
    return uniqueBySourceId(jobs);
  } catch (error) {
    console.error('[usajobs] Error fetching from USAJobs:', error.message);
    return [];
  }
}

async function fetchJoobleJobs() {
  const apiKey = String(process.env.JOOBLE_API_KEY || '').trim();
  if (!apiKey) {
    console.warn('[jooble] Missing credentials (JOOBLE_API_KEY)');
    return [];
  }

  const limit = Math.min(100, Math.max(10, Number(process.env.JOOBLE_RESULTS_PER_PAGE || 30)));
  const keywords = String(process.env.JOOBLE_KEYWORDS || 'software,developer,data,analyst,engineer')
    .split(',')
    .map((value) => normalizeText(value))
    .filter(Boolean);
  const now = new Date();
  const jobs = [];

  for (const keyword of keywords.slice(0, 4)) {
    try {
      const { data } = await axios.post(
        `${JOOBLE_ENDPOINT}/${apiKey}`,
        {
          keywords: keyword,
          page: 1,
        },
        {
          timeout: 20000,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        }
      );

      const items = Array.isArray(data?.jobs) ? data.jobs.slice(0, limit) : [];
      console.log(`[jooble] Keyword "${keyword}": Found ${items.length} jobs`);

      items.forEach((item, index) => {
        try {
          const title = normalizeText(item?.title || '');
          if (!title) return;

          const company = normalizeText(item?.company || 'Unknown Company');
          const description = cleanHtmlText(item?.snippet || '');
          const link = normalizeText(item?.link || '');
          const location = normalizeApiLocation(item?.location || 'Remote');
          const salary = normalizeText(item?.salary || 'Not disclosed');
          const postedAt = parseApiDate(item?.updated || item?.pubDate, now);
          const postedLabel = formatRelativeDateLabel(postedAt, now);
          const skills = inferSkills(title, description);
          const originalPlatform = detectOriginalPlatform(link);

          if (!link) return;

          jobs.push({
            source: 'Jooble',
            sourceId: buildSourceId('jooble', title, company, link, `${keyword}-${index}`),
            title,
            company,
            location,
            type: /intern/i.test(title) ? 'Internship' : 'Job',
            experience: inferExperienceFromText(title, description),
            salary,
            postedLabel,
            applicantsCount: null,
            description: description.slice(0, 700),
            tags: unique(['jooble', ...tokenizeForTags(title), ...(skills.slice(0, 2) || [])]),
            skillsRequired: skills,
            link,
            postedAt,
            originalPlatform,
            aggregator: 'Jooble',
          });
        } catch (itemError) {
          console.warn(`[jooble] Error parsing job item: ${itemError.message}`);
        }
      });
    } catch (keywordError) {
      console.error(`[jooble] Error fetching for keyword "${keyword}":`, keywordError.message);
    }
  }

  console.log(`[jooble] Fetched ${jobs.length} jobs total from Jooble`);
  return uniqueBySourceId(jobs);
}

function formatRelativeDateLabel(postedAt, now = new Date()) {
  const posted = parseApiDate(postedAt, now).getTime();
  const diffMinutes = Math.max(0, Math.floor((now.getTime() - posted) / (60 * 1000)));

  if (diffMinutes < 60) return `${Math.max(1, diffMinutes)} mins ago`;
  const hours = Math.floor(diffMinutes / 60);
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days <= 1 ? '1 day ago' : `${days} days ago`;
}

function inferExperienceFromText(title = '', description = '') {
  const text = normalizeSkillText(`${title} ${description}`);
  const yearMatch = text.match(/(\d+)\s*\+?\s*(?:years|year|yrs|yr)/i);

  if (yearMatch) {
    const years = Number(yearMatch[1]);
    if (years <= 1) return '0-1 years';
    if (years <= 2) return '0-2 years';
    if (years <= 4) return '2-4 years';
    return `${years}+ years`;
  }

  if (/intern|entry level|fresher|graduate/.test(text)) {
    return '0-2 years';
  }

  return 'Not specified';
}

const SOURCE_FETCHERS = {
  internshala: fetchInternshalaJobs,
  unstop: fetchUnstopJobs,
  adzuna: fetchAdzunaJobs,
  usajobs: fetchUsaJobs,
  jooble: fetchJoobleJobs,
};

function getEnabledSourceFetchers() {
  const requestedSources = String(
    process.env.JOB_SOURCES || 'internshala,unstop,adzuna,usajobs,jooble'
  )
    .split(',')
    .map((value) => normalizeText(value).toLowerCase())
    .filter(Boolean);

  return requestedSources
    .filter((source) => SOURCE_FETCHERS[source])
    .map((source) => ({
      key: source,
      name: source.toUpperCase(),
      fetcher: SOURCE_FETCHERS[source],
    }));
}

function tokenizeForTags(value = '') {
  return normalizeText(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token && token.length > 2)
    .slice(0, 4);
}

function uniqueBySourceId(jobs) {
  const map = new Map();

  jobs.forEach((job) => {
    if (!job?.sourceId || map.has(job.sourceId)) return;
    map.set(job.sourceId, job);
  });

  return Array.from(map.values());
}

module.exports = {
  fetchInternshalaJobs,
  fetchUnstopJobs,
  fetchAdzunaJobs,
  fetchUsaJobs,
  fetchJoobleJobs,
  getEnabledSourceFetchers,
  inferSkills,
  unique,
  detectOriginalPlatform,
};
