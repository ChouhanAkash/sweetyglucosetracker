const pool = require('../config/db');
const { parsePositiveInt } = require('../utils/validators');
const { queryPaginatedReadings } = require('./readingsController');
const {
  computeDailyReport,
  computeMonthToDateReport,
  computePreviousMonthReport,
  sendCachedReport,
} = require('./reportsController');

/**
 * Verifies the requested patient is explicitly assigned to the authenticated doctor.
 */
async function verifyPatientAssignment(doctorId, rawPatientId) {
  const patientId = parsePositiveInt(rawPatientId);
  if (!patientId) {
    return { status: 400, message: 'Invalid patient ID.' };
  }

  const result = await pool.query(
    `SELECT u.id, u.name, u.email, u.created_at
     FROM doctor_patients dp
     INNER JOIN users u ON u.id = dp.patient_id
     WHERE dp.doctor_id = $1 AND dp.patient_id = $2 AND u.role = 'patient'`,
    [doctorId, patientId]
  );

  if (result.rows.length === 0) {
    return {
      status: 403,
      message: 'You are not assigned to view this patient.',
    };
  }

  return { status: 200, patient: result.rows[0] };
}

async function getAssignedPatients(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT
         u.id,
         u.name,
         u.email,
         dp.created_at AS assigned_at,
         COUNT(r.id)::int AS total_readings,
         MAX(r.reading_date) AS last_reading_date
       FROM doctor_patients dp
       INNER JOIN users u ON u.id = dp.patient_id
       LEFT JOIN readings r ON r.user_id = u.id
       WHERE dp.doctor_id = $1 AND u.role = 'patient'
       GROUP BY u.id, u.name, u.email, dp.created_at
       ORDER BY u.name ASC`,
      [req.user.id]
    );

    return res.status(200).json({
      patients: result.rows,
    });
  } catch (err) {
    return next(err);
  }
}

async function getPatientReadings(req, res, next) {
  try {
    const check = await verifyPatientAssignment(req.user.id, req.params.patientId);
    if (check.status !== 200) {
      return res.status(check.status).json({ message: check.message });
    }

    const result = await queryPaginatedReadings(check.patient.id, req.query);
    if (result.status !== 200) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({
      patient: check.patient,
      ...result.data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getPatientDailyReport(req, res, next) {
  try {
    const check = await verifyPatientAssignment(req.user.id, req.params.patientId);
    if (check.status !== 200) {
      return res.status(check.status).json({ message: check.message });
    }
    return await sendCachedReport(
      res,
      check.patient.id,
      'daily',
      req.query.date,
      computeDailyReport
    );
  } catch (err) {
    return next(err);
  }
}

async function getPatientMonthToDateReport(req, res, next) {
  try {
    const check = await verifyPatientAssignment(req.user.id, req.params.patientId);
    if (check.status !== 200) {
      return res.status(check.status).json({ message: check.message });
    }
    return await sendCachedReport(
      res,
      check.patient.id,
      'month-to-date',
      req.query.date,
      computeMonthToDateReport
    );
  } catch (err) {
    return next(err);
  }
}

async function getPatientPreviousMonthReport(req, res, next) {
  try {
    const check = await verifyPatientAssignment(req.user.id, req.params.patientId);
    if (check.status !== 200) {
      return res.status(check.status).json({ message: check.message });
    }
    return await sendCachedReport(
      res,
      check.patient.id,
      'previous-month',
      req.query.date,
      computePreviousMonthReport
    );
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAssignedPatients,
  getPatientReadings,
  getPatientDailyReport,
  getPatientMonthToDateReport,
  getPatientPreviousMonthReport,
};
