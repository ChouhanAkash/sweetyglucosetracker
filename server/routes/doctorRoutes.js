const express = require('express');
const {
  getAssignedPatients,
  getPatientReadings,
  getPatientDailyReport,
  getPatientMonthToDateReport,
  getPatientPreviousMonthReport,
} = require('../controllers/doctorController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

// All doctor endpoints require an authenticated user with role = 'doctor'
router.use(authMiddleware);
router.use(requireRole('doctor'));

router.get('/patients', getAssignedPatients);
router.get('/patients/:patientId/readings', getPatientReadings);
router.get('/patients/:patientId/reports/daily', getPatientDailyReport);
router.get('/patients/:patientId/reports/month-to-date', getPatientMonthToDateReport);
router.get('/patients/:patientId/reports/previous-month', getPatientPreviousMonthReport);

module.exports = router;
