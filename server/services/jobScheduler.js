const cron = require('node-cron');
const { refreshJobsCache } = require('./jobIngestionService');

let jobTask = null;
let refreshInProgress = false;
const JOB_REFRESH_CRON = process.env.JOB_REFRESH_CRON || '0 */2 * * *';
const JOB_STARTUP_REFRESH_DELAY_MS = Math.max(5000, Number(process.env.JOB_STARTUP_REFRESH_DELAY_MS || 15000));

async function runRefresh(trigger) {
  if (refreshInProgress) {
    console.warn(`[job-scheduler] ${trigger} skipped: refresh already in progress`);
    return;
  }

  refreshInProgress = true;

  try {
    const result = await refreshJobsCache(trigger);
    console.log(
      `[job-scheduler] ${trigger}: fetched=${result.fetched}, healthyScraped=${result.healthyScrapedCount}, active=${result.active}, deactivated=${result.deactivated}, fallback=${result.usedFallback}`
    );
  } catch (error) {
    console.error(`[job-scheduler] ${trigger} failed:`, error.message);
  } finally {
    refreshInProgress = false;
  }
}

function startJobScheduler() {
  if (jobTask) return;

  jobTask = cron.schedule(JOB_REFRESH_CRON, async () => {
    await runRefresh(`cron-${JOB_REFRESH_CRON}`);
  });

  setTimeout(() => {
    runRefresh('startup');
  }, JOB_STARTUP_REFRESH_DELAY_MS);
}

module.exports = {
  startJobScheduler,
};
