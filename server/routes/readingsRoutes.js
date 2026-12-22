const express = require('express');
const {
  createReading,
  getReadings,
  getReadingById,
  updateReading,
  deleteReading,
} = require('../controllers/readingsController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

// All reading endpoints require an authenticated patient (doctors are read-only via /api/doctor/*)
router.use(authMiddleware);
router.use(requireRole('patient'));

router.post('/', createReading);
router.get('/', getReadings);
router.get('/:id', getReadingById);
router.put('/:id', updateReading);
router.delete('/:id', deleteReading);

module.exports = router;
