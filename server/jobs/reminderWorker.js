const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { Queue, Worker } = require('bullmq');
const IORedis = require('ioredis');
const pool = require('../config/db');
const runMigrations = require('../database/migrate');
const { getRedisUrl } = require('../config/redis');
const { processDailyReminders } = require('./reminderJob');

const QUEUE_NAME = 'daily-reminders';
const JOB_NAME = 'log-daily-reminders';
const DEFAULT_CRON = '0 20 * * *'; // 8:00 PM daily

async function startWorker() {
  await runMigrations();

  const redisUrl = getRedisUrl();
  const connection = new IORedis(redisUrl, {
    maxRetriesPerRequest: null,
  });

  connection.on('error', (err) => {
    console.error('[ReminderWorker] Redis connection error:', err.message);
  });

  const queue = new Queue(QUEUE_NAME, { connection });

  const cronPattern = process.env.REMINDER_CRON || DEFAULT_CRON;
  await queue.add(
    JOB_NAME,
    {},
    {
      repeat: { pattern: cronPattern },
      jobId: 'daily-reminder-schedule',
      removeOnComplete: 20,
      removeOnFail: 50,
    }
  );
  console.log(`[ReminderWorker] Scheduled "${JOB_NAME}" with cron "${cronPattern}".`);

  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const targetDate = job.data?.date;
      const summary = await processDailyReminders(targetDate);
      console.log(
        `[ReminderWorker] Completed ${job.name} (${summary.date}): eligible=${summary.eligibleCount}, created=${summary.createdCount}, skipped=${summary.skippedCount}`
      );
      return summary;
    },
    { connection }
  );

  worker.on('failed', (job, err) => {
    console.error(
      `[ReminderWorker] Job ${job?.id || 'unknown'} failed:`,
      err.message
    );
  });

  // Optionally run one immediate check when worker starts with RUN_ON_START=true
  if (process.env.REMINDER_RUN_ON_START === 'true') {
    await queue.add(JOB_NAME, {}, { removeOnComplete: true });
    console.log('[ReminderWorker] Enqueued startup reminder check.');
  }

  const shutdown = async () => {
    console.log('[ReminderWorker] Shutting down gracefully...');
    await worker.close();
    await queue.close();
    await connection.quit();
    await pool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  startWorker().catch((err) => {
    console.error('[ReminderWorker] Failed to start:', err.message);
    process.exit(1);
  });
}
