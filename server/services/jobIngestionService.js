const Job = require('../models/Job');
const fallbackJobs = require('../data/fallbackJobs');
const { getEnabledSourceFetchers, inferSkills, unique } = require('./jobScraper');

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_HEALTHY_SOURCE_RESULTS = Math.max(1, Number(process.env.JOB_SOURCE_MIN_RESULTS || 3));
const MIN_TOTAL_SCRAPED_JOBS = Math.max(
  MIN_HEALTHY_SOURCE_RESULTS,
  Number(process.env.JOB_MIN_TOTAL_RESULTS || 20)
);
const MAX_JOB_AGE_DAYS = Math.max(1, Number(process.env.JOB_MAX_AGE_DAYS || 14));

let activeRefreshPromise = null;

function safeDate(value, fallback = new Date()) {
  const date = value ? new Date(value) : fallback;
  return Number.isNaN(date.getTime()) ? fallback : date;
}

function normalizeJobKeyPart(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/node\.js/g, 'nodejs')
    .replace(/next\.js/g, 'nextjs')
    .replace(/react\.js/g, 'react')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function buildJobDedupeKey(job) {
  const title = normalizeJobKeyPart(job.title);
  const company = normalizeJobKeyPart(job.company);
  const type = normalizeJobKeyPart(job.type || 'internship');

  return [title, company, type].filter(Boolean).join('|').slice(0, 200);
}

function scoreJobQuality(job) {
  const descriptionLength = String(job.description || '').trim().length;
  const skillsCount = unique(job.skillsRequired || []).length;
  const hasExternalLink = Boolean(String(job.link || '').trim());
  const nonFallbackSource = String(job.source || '').toLowerCase() !== 'fallback';
  const nonRemoteLocation = ['remote', ''].includes(String(job.location || '').trim().toLowerCase()) ? 0 : 1;

  return (
    skillsCount * 4 +
    Math.min(6, Math.floor(descriptionLength / 80)) +
    (hasExternalLink ? 4 : 0) +
    (nonFallbackSource ? 3 : 0) +
    nonRemoteLocation
  );
}

function preferBetterJob(existing, candidate) {
  const existingPostedAt = safeDate(existing.postedAt, new Date(0)).getTime();
  const candidatePostedAt = safeDate(candidate.postedAt, new Date(0)).getTime();

  if (candidatePostedAt !== existingPostedAt) {
    return candidatePostedAt > existingPostedAt ? candidate : existing;
  }

  return scoreJobQuality(candidate) > scoreJobQuality(existing) ? candidate : existing;
}

function toDocument(job, now, refreshToken) {
  const title = String(job.title || '').trim();
  const company = String(job.company || '').trim() || 'Unknown Company';
  const source = String(job.source || 'Fallback').trim();
  const sourceId = String(job.sourceId || `${source}-${title}-${company}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 200);

  const description = String(job.description || '').trim();
  const skillsRequired = unique(job.skillsRequired?.length ? job.skillsRequired : inferSkills(title, description));
  const postedAt = safeDate(job.postedAt, now);
  const isDemoData = String(job.source || '').toLowerCase() === 'fallback';

  return {
    source,
    sourceId,
    title,
    company,
    dedupeKey: buildJobDedupeKey({ title, company, type: job.type }),
    link: String(job.link || '').trim(),
    location: String(job.location || 'Remote').trim(),
    type: String(job.type || 'Internship').trim(),
    experience: String(job.experience || '0-2 years').trim(),
    salary: String(job.salary || 'Not disclosed').trim(),
    postedLabel: String(job.postedLabel || '').trim(),
    applicantsCount: Number.isFinite(Number(job.applicantsCount)) ? Number(job.applicantsCount) : null,
    description,
    tags: unique(job.tags || []),
    skillsRequired,
    postedAt,
    lastSeenAt: now,
    refreshToken,
    isActive: true,
    originalPlatform: String(job.originalPlatform || '').trim(),
    aggregator: String(job.aggregator || '').trim(),
    isDemoData,
  };
}

async function scrapeSource(name, fetcher) {
  try {
    const jobs = uniqueByCompositeKey(await fetcher());
    const healthy = jobs.length >= MIN_HEALTHY_SOURCE_RESULTS;

    if (!healthy) {
      console.warn(
        `[job-ingestion] ${name} returned ${jobs.length} jobs; expected at least ${MIN_HEALTHY_SOURCE_RESULTS}.`
      );
    }

    return {
      name,
      count: jobs.length,
      healthy,
      jobs,
      error: null,
    };
  } catch (error) {
    console.error(`[job-ingestion] ${name} scrape failed:`, error.message);

    return {
      name,
      count: 0,
      healthy: false,
      jobs: [],
      error: error.message,
    };
  }
}

async function scrapeAllSources() {
  const sourceFetchers = getEnabledSourceFetchers();

  if (!sourceFetchers.length) {
    return {
      jobs: [],
      health: [],
      healthyJobCount: 0,
    };
  }

  const health = await Promise.all(
    sourceFetchers.map((source) => scrapeSource(source.name, source.fetcher))
  );

  const healthyJobs = uniqueByCanonicalKey(health.flatMap((source) => source.jobs));

  if (healthyJobs.length < MIN_TOTAL_SCRAPED_JOBS) {
    console.warn(
      `[job-ingestion] Healthy scrape volume ${healthyJobs.length} is below minimum ${MIN_TOTAL_SCRAPED_JOBS}; returning scraped jobs without fallback.`
    );
  }

  return {
    jobs: healthyJobs,
    health,
    healthyJobCount: healthyJobs.length,
  };
}

function uniqueByCompositeKey(jobs) {
  const map = new Map();

  jobs.forEach((job) => {
    const key = `${job.source || 'x'}|${job.sourceId || 'y'}`;
    if (!map.has(key)) map.set(key, job);
  });

  return Array.from(map.values());
}

function uniqueByCanonicalKey(jobs) {
  const map = new Map();

  jobs.forEach((job) => {
    const key = buildJobDedupeKey(job) || `${job.source || 'x'}|${job.sourceId || 'y'}`;
    const existing = map.get(key);

    if (!existing) {
      map.set(key, job);
      return;
    }

    map.set(key, preferBetterJob(existing, job));
  });

  return Array.from(map.values());
}

async function upsertJobs(jobs, refreshToken) {
  const now = new Date();
  const documents = jobs
    .map((job) => toDocument(job, now, refreshToken))
    .filter((job) => job.title && job.company && job.source && job.sourceId);

  if (!documents.length) {
    const active = await Job.countDocuments({ isActive: true });
    return { upserted: 0, active, deactivated: 0 };
  }

  const operations = documents.map((job) => ({
    updateOne: {
      filter: { source: job.source, sourceId: job.sourceId },
      update: { $set: job },
      upsert: true,
    },
  }));

  const result = await Job.bulkWrite(operations, { ordered: false });
  const staleCutoff = new Date(now.getTime() - MAX_JOB_AGE_DAYS * DAY_MS);

  const deactivationResult = await Job.updateMany(
    {
      isActive: true,
      $or: [{ refreshToken: { $ne: refreshToken } }, { postedAt: { $lt: staleCutoff } }],
    },
    { $set: { isActive: false } }
  );

  const active = await Job.countDocuments({ isActive: true });

  return {
    upserted: (result.upsertedCount || 0) + (result.modifiedCount || 0),
    active,
    deactivated: deactivationResult.modifiedCount || 0,
  };
}

async function refreshJobsCache(trigger = 'manual') {
  if (activeRefreshPromise) return activeRefreshPromise;

  activeRefreshPromise = (async () => {
    const refreshToken = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const scraped = await scrapeAllSources();
    const usedFallback = scraped.jobs.length === 0;
    const inputJobs = usedFallback ? fallbackJobs : scraped.jobs;
    const stats = await upsertJobs(inputJobs, refreshToken);

    return {
      trigger,
      fetched: inputJobs.length,
      healthyScrapedCount: scraped.healthyJobCount,
      ...stats,
      usedFallback,
      sourceHealth: scraped.health,
      refreshedAt: new Date(),
    };
  })();

  try {
    return await activeRefreshPromise;
  } finally {
    activeRefreshPromise = null;
  }
}

module.exports = {
  refreshJobsCache,
  buildJobDedupeKey,
  MAX_JOB_AGE_DAYS,
};
