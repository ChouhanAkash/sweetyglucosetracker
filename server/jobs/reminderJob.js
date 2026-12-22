const pool = require('../config/db');
const { MAX_READINGS_PER_DAY } = require('../utils/constants');
const { getTodayString } = require('../utils/dateUtils');

/**
 * Finds all patients who have fewer than 4 readings on targetDate and inserts
 * a daily reminder log row (deduplicated per user + date via DB constraint).
 * Does not send real emails or push notifications.
 */
async function processDailyReminders(targetDate = getTodayString()) {
  const eligibleResult = await pool.query(
    `SELECT u.id, u.name, COUNT(r.id)::int AS reading_count
     FROM users u
     LEFT JOIN readings r
       ON r.user_id = u.id
      AND r.reading_date = $1
     WHERE u.role = 'patient'
     GROUP BY u.id, u.name
     HAVING COUNT(r.id) < $2
     ORDER BY u.id ASC`,
    [targetDate, MAX_READINGS_PER_DAY]
  );

  let createdCount = 0;
  let skippedCount = 0;

  for (const user of eligibleResult.rows) {
    const remaining = MAX_READINGS_PER_DAY - user.reading_count;
    const message = `Reminder for ${user.name}: you have logged ${user.reading_count} of ${MAX_READINGS_PER_DAY} glucose readings on ${targetDate}. ${remaining} remaining today.`;

    const insertResult = await pool.query(
      `INSERT INTO reminder_logs (user_id, reminder_date, reading_count, message)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, reminder_date) DO NOTHING
       RETURNING id`,
      [user.id, targetDate, user.reading_count, message]
    );

    if (insertResult.rowCount > 0) {
      createdCount += 1;
    } else {
      skippedCount += 1;
    }
  }

  return {
    date: targetDate,
    eligibleCount: eligibleResult.rows.length,
    createdCount,
    skippedCount,
  };
}

module.exports = {
  processDailyReminders,
};
