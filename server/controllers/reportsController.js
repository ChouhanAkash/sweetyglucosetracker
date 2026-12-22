const pool = require('../config/db');
const {
  getTodayString,
  isValidDateString,
  getMonthStart,
  getPreviousMonthRange,
} = require('../utils/dateUtils');
const {
  buildReportCacheKey,
  getCachedJson,
  setCachedJson,
} = require('../utils/cache');

const SLOT_ORDER_SQL = `
  CASE time_slot
    WHEN 'Morning (fasting)' THEN 1
    WHEN 'After breakfast' THEN 2
    WHEN 'After lunch' THEN 3
    WHEN 'After dinner' THEN 4
    ELSE 5
  END
`;

function resolveReportDate(queryDate) {
  const dateStr = queryDate || getTodayString();
  if (!isValidDateString(dateStr)) {
    return null;
  }
  return dateStr;
}

function summarizeRows(rows) {
  const count = rows.length;
  if (count === 0) {
    return {
      count: 0,
      highest: null,
      lowest: null,
      average: null,
    };
  }

  let highest = rows[0].glucose_value;
  let lowest = rows[0].glucose_value;
  let sum = 0;

  for (const row of rows) {
    const val = row.glucose_value;
    if (val > highest) highest = val;
    if (val < lowest) lowest = val;
    sum += val;
  }

  return {
    count,
    highest,
    lowest,
    average: Number((sum / count).toFixed(1)),
  };
}

async function computeDailyReport(userId, selectedDate) {
  const result = await pool.query(
    `SELECT id, reading_date, time_slot, glucose_value, created_at, updated_at
     FROM readings
     WHERE user_id = $1 AND reading_date = $2
     ORDER BY ${SLOT_ORDER_SQL} ASC`,
    [userId, selectedDate]
  );

  return {
    date: selectedDate,
    ...summarizeRows(result.rows),
    readings: result.rows,
  };
}

async function computeMonthToDateReport(userId, selectedDate) {
  const startDate = getMonthStart(selectedDate);
  const result = await pool.query(
    `SELECT id, reading_date, time_slot, glucose_value
     FROM readings
     WHERE user_id = $1
       AND reading_date >= $2
       AND reading_date <= $3
     ORDER BY reading_date ASC, ${SLOT_ORDER_SQL} ASC`,
    [userId, startDate, selectedDate]
  );

  return {
    start_date: startDate,
    end_date: selectedDate,
    ...summarizeRows(result.rows),
    readings: result.rows,
  };
}

async function computePreviousMonthReport(userId, selectedDate) {
  const { startDate, endDate, monthLabel } = getPreviousMonthRange(selectedDate);
  const result = await pool.query(
    `SELECT id, reading_date, time_slot, glucose_value
     FROM readings
     WHERE user_id = $1
       AND reading_date >= $2
       AND reading_date <= $3
     ORDER BY reading_date ASC, ${SLOT_ORDER_SQL} ASC`,
    [userId, startDate, endDate]
  );

  return {
    start_date: startDate,
    end_date: endDate,
    month_label: monthLabel,
    ...summarizeRows(result.rows),
    readings: result.rows,
  };
}

/**
 * Shared cached report runner used by both patient and doctor endpoints.
 * Cache keys are always scoped to the target patient's userId.
 */
async function sendCachedReport(res, userId, reportType, queryDate, computeFn) {
  const selectedDate = resolveReportDate(queryDate);
  if (!selectedDate) {
    return res.status(400).json({
      message: 'Please provide a valid date in YYYY-MM-DD format.',
    });
  }

  const cacheKey = buildReportCacheKey(userId, reportType, selectedDate);
  const cached = await getCachedJson(cacheKey);
  if (cached) {
    res.set('X-Cache', 'HIT');
    return res.status(200).json(cached);
  }

  const report = await computeFn(userId, selectedDate);
  const stored = await setCachedJson(cacheKey, report);
  res.set('X-Cache', stored ? 'MISS' : 'BYPASS');
  return res.status(200).json(report);
}

async function getDailyReport(req, res, next) {
  try {
    return await sendCachedReport(
      res,
      req.user.id,
      'daily',
      req.query.date,
      computeDailyReport
    );
  } catch (err) {
    return next(err);
  }
}

async function getMonthToDateReport(req, res, next) {
  try {
    return await sendCachedReport(
      res,
      req.user.id,
      'month-to-date',
      req.query.date,
      computeMonthToDateReport
    );
  } catch (err) {
    return next(err);
  }
}

async function getPreviousMonthReport(req, res, next) {
  try {
    return await sendCachedReport(
      res,
      req.user.id,
      'previous-month',
      req.query.date,
      computePreviousMonthReport
    );
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDailyReport,
  getMonthToDateReport,
  getPreviousMonthReport,
  computeDailyReport,
  computeMonthToDateReport,
  computePreviousMonthReport,
  sendCachedReport,
};
