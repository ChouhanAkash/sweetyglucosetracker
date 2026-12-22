const pool = require('../config/db');
const { MAX_READINGS_PER_DAY } = require('../utils/constants');
const { validateReadingInput, parsePositiveInt } = require('../utils/validators');
const { isValidDateString } = require('../utils/dateUtils');
const { invalidateUserReportCache } = require('../utils/cache');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Parses and validates pagination query params (page & limit).
 */
function parsePaginationParams(query = {}) {
  let page = DEFAULT_PAGE;
  let limit = DEFAULT_LIMIT;

  if (query.page !== undefined) {
    const parsedPage = parsePositiveInt(query.page);
    if (!parsedPage) {
      return { error: 'Page must be a positive whole number.' };
    }
    page = parsedPage;
  }

  if (query.limit !== undefined) {
    const parsedLimit = parsePositiveInt(query.limit);
    if (!parsedLimit || parsedLimit > MAX_LIMIT) {
      return {
        error: `Limit must be a whole number between 1 and ${MAX_LIMIT}.`,
      };
    }
    limit = parsedLimit;
  }

  return { page, limit, offset: (page - 1) * limit };
}

/**
 * Shared paginated readings query reused by both patient and doctor endpoints.
 */
async function queryPaginatedReadings(userId, query = {}) {
  const { date } = query;
  const paginationParams = parsePaginationParams(query);
  if (paginationParams.error) {
    return { status: 400, message: paginationParams.error };
  }

  const { page, limit, offset } = paginationParams;
  const filterParams = [userId];
  let whereClause = 'WHERE user_id = $1';

  if (date !== undefined) {
    if (!isValidDateString(date)) {
      return {
        status: 400,
        message: 'Invalid date filter. Use YYYY-MM-DD format.',
      };
    }
    filterParams.push(date);
    whereClause += ` AND reading_date = $${filterParams.length}`;
  }

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total FROM readings ${whereClause}`,
    filterParams
  );
  const totalRecords = countResult.rows[0].total;
  const totalPages = totalRecords === 0 ? 0 : Math.ceil(totalRecords / limit);

  const dataParams = [...filterParams, limit, offset];
  const dataResult = await pool.query(
    `SELECT id, user_id, reading_date, time_slot, glucose_value, created_at, updated_at
     FROM readings
     ${whereClause}
     ORDER BY reading_date DESC, created_at DESC, id DESC
     LIMIT $${dataParams.length - 1}
     OFFSET $${dataParams.length}`,
    dataParams
  );

  return {
    status: 200,
    data: {
      readings: dataResult.rows,
      pagination: {
        page,
        limit,
        totalRecords,
        totalPages,
      },
    },
  };
}

async function createReading(req, res, next) {
  try {
    const { reading_date, time_slot, glucose_value } = req.body || {};
    const errors = validateReadingInput({
      reading_date,
      time_slot,
      glucose_value,
    });

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: Object.values(errors)[0],
        errors,
      });
    }

    const numericValue = Number(String(glucose_value).trim());
    const userId = req.user.id;

    const existingForDate = await pool.query(
      'SELECT id, time_slot FROM readings WHERE user_id = $1 AND reading_date = $2',
      [userId, reading_date]
    );

    if (existingForDate.rows.length >= MAX_READINGS_PER_DAY) {
      return res.status(400).json({
        message: 'You can add only 4 readings per day.',
        errors: { reading_date: 'You can add only 4 readings per day.' },
      });
    }

    const duplicateSlot = existingForDate.rows.find(
      (row) => row.time_slot === time_slot
    );
    if (duplicateSlot) {
      const msg = `You already have an ${time_slot} reading for this date.`;
      return res.status(409).json({
        message: msg,
        errors: { time_slot: msg },
      });
    }

    const result = await pool.query(
      `INSERT INTO readings (user_id, reading_date, time_slot, glucose_value)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, reading_date, time_slot, glucose_value, created_at, updated_at`,
      [userId, reading_date, time_slot, numericValue]
    );

    // Clear only this user's cached reports so updated stats are returned
    await invalidateUserReportCache(userId);

    return res.status(201).json({
      message: 'Reading saved successfully.',
      reading: result.rows[0],
    });
  } catch (err) {
    if (err.code === '23505') {
      const timeSlot = req.body?.time_slot || 'selected';
      const msg = `You already have an ${timeSlot} reading for this date.`;
      return res.status(409).json({
        message: msg,
        errors: { time_slot: msg },
      });
    }
    return next(err);
  }
}

async function getReadings(req, res, next) {
  try {
    const result = await queryPaginatedReadings(req.user.id, req.query);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(200).json(result.data);
  } catch (err) {
    return next(err);
  }
}

async function getReadingById(req, res, next) {
  try {
    const readingId = parsePositiveInt(req.params.id);
    if (!readingId) {
      return res.status(400).json({ message: 'Invalid reading ID.' });
    }

    const result = await pool.query(
      `SELECT id, user_id, reading_date, time_slot, glucose_value, created_at, updated_at
       FROM readings
       WHERE id = $1 AND user_id = $2`,
      [readingId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Reading not found.' });
    }

    return res.status(200).json({
      reading: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function updateReading(req, res, next) {
  try {
    const readingId = parsePositiveInt(req.params.id);
    if (!readingId) {
      return res.status(400).json({ message: 'Invalid reading ID.' });
    }

    const existingResult = await pool.query(
      `SELECT id, user_id, reading_date, time_slot, glucose_value
       FROM readings
       WHERE id = $1 AND user_id = $2`,
      [readingId, req.user.id]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({ message: 'Reading not found.' });
    }

    const { reading_date, time_slot, glucose_value } = req.body || {};
    const errors = validateReadingInput({
      reading_date,
      time_slot,
      glucose_value,
    });

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: Object.values(errors)[0],
        errors,
      });
    }

    const numericValue = Number(String(glucose_value).trim());
    const userId = req.user.id;

    // Exclude the reading being edited so updating it never conflicts with itself
    const otherReadingsOnDate = await pool.query(
      `SELECT id, time_slot
       FROM readings
       WHERE user_id = $1 AND reading_date = $2 AND id <> $3`,
      [userId, reading_date, readingId]
    );

    if (otherReadingsOnDate.rows.length >= MAX_READINGS_PER_DAY) {
      return res.status(400).json({
        message: 'You can add only 4 readings per day.',
        errors: { reading_date: 'You can add only 4 readings per day.' },
      });
    }

    const duplicateSlot = otherReadingsOnDate.rows.find(
      (row) => row.time_slot === time_slot
    );
    if (duplicateSlot) {
      const msg = `You already have an ${time_slot} reading for this date.`;
      return res.status(409).json({
        message: msg,
        errors: { time_slot: msg },
      });
    }

    const updateResult = await pool.query(
      `UPDATE readings
       SET reading_date = $1,
           time_slot = $2,
           glucose_value = $3,
           updated_at = NOW()
       WHERE id = $4 AND user_id = $5
       RETURNING id, user_id, reading_date, time_slot, glucose_value, created_at, updated_at`,
      [reading_date, time_slot, numericValue, readingId, userId]
    );

    await invalidateUserReportCache(userId);

    return res.status(200).json({
      message: 'Reading updated successfully.',
      reading: updateResult.rows[0],
    });
  } catch (err) {
    if (err.code === '23505') {
      const timeSlot = req.body?.time_slot || 'selected';
      const msg = `You already have an ${timeSlot} reading for this date.`;
      return res.status(409).json({
        message: msg,
        errors: { time_slot: msg },
      });
    }
    return next(err);
  }
}

async function deleteReading(req, res, next) {
  try {
    const readingId = parsePositiveInt(req.params.id);
    if (!readingId) {
      return res.status(400).json({ message: 'Invalid reading ID.' });
    }

    const result = await pool.query(
      'DELETE FROM readings WHERE id = $1 AND user_id = $2 RETURNING id',
      [readingId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Reading not found.' });
    }

    await invalidateUserReportCache(req.user.id);

    return res.status(200).json({
      message: 'Reading deleted successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createReading,
  getReadings,
  getReadingById,
  updateReading,
  deleteReading,
  queryPaginatedReadings,
};
