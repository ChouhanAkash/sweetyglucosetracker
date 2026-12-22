const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const runMigrations = require('./migrate');
const { formatDateString } = require('../utils/dateUtils');

const DEMO_USER = {
  name: 'Sweety Sharma',
  email: 'demo@sweety.com',
  password: 'Sweety@123',
  role: 'patient',
};

const DEMO_DOCTOR = {
  name: 'Dr. Arjun Mehta',
  email: 'doctor@sweety.com',
  password: 'Doctor@123',
  role: 'doctor',
};

/**
 * Generates realistic blood glucose sample readings across:
 * - today and recent days in the current month
 * - multiple days throughout the previous calendar month
 */
function buildSampleReadings() {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const todayDate = today.getDate();

  const readings = [];

  const addDayReadings = (dateObj, valuesBySlot) => {
    const dateStr = formatDateString(dateObj);
    for (const [timeSlot, glucoseValue] of Object.entries(valuesBySlot)) {
      readings.push({ dateStr, timeSlot, glucoseValue });
    }
  };

  const currentMonthPatterns = [
    { 'Morning (fasting)': 94, 'After breakfast': 132, 'After lunch': 124, 'After dinner': 118 },
    { 'Morning (fasting)': 98, 'After breakfast': 142, 'After lunch': 131, 'After dinner': 126 },
    { 'Morning (fasting)': 91, 'After breakfast': 128, 'After lunch': 119, 'After dinner': 114 },
    { 'Morning (fasting)': 105, 'After breakfast': 154, 'After lunch': 138, 'After dinner': 129 },
    { 'Morning (fasting)': 89, 'After breakfast': 121, 'After lunch': 116, 'After dinner': 112 },
    { 'Morning (fasting)': 102, 'After breakfast': 146, 'After lunch': 134, 'After dinner': 122 },
  ];

  for (let offset = 0; offset < 12; offset += 1) {
    const dayNum = todayDate - offset;
    if (dayNum < 1) break;
    if (offset === 6) continue;
    const d = new Date(year, month, dayNum);
    const pattern = currentMonthPatterns[offset % currentMonthPatterns.length];

    if (offset === 0) {
      addDayReadings(d, {
        'Morning (fasting)': pattern['Morning (fasting)'],
        'After breakfast': pattern['After breakfast'],
        'After lunch': pattern['After lunch'],
      });
    } else {
      addDayReadings(d, pattern);
    }
  }

  const prevMonthLastDay = new Date(year, month, 0).getDate();
  const prevMonthPatterns = [
    { 'Morning (fasting)': 96, 'After breakfast': 138, 'After lunch': 129, 'After dinner': 124 },
    { 'Morning (fasting)': 101, 'After breakfast': 148, 'After lunch': 141, 'After dinner': 133 },
    { 'Morning (fasting)': 92, 'After breakfast': 126, 'After lunch': 122, 'After dinner': 117 },
    { 'Morning (fasting)': 108, 'After breakfast': 162, 'After lunch': 145, 'After dinner': 135 },
    { 'Morning (fasting)': 88, 'After breakfast': 119, 'After lunch': 115, 'After dinner': 110 },
    { 'Morning (fasting)': 99, 'After breakfast': 144, 'After lunch': 136, 'After dinner': 128 },
  ];

  for (let day = 2; day <= prevMonthLastDay; day += 2) {
    const d = new Date(year, month - 1, day);
    const pattern = prevMonthPatterns[day % prevMonthPatterns.length];
    addDayReadings(d, pattern);
  }

  return readings;
}

async function ensureUser(account) {
  const existing = await pool.query(
    'SELECT id, name, email, role FROM users WHERE email = $1',
    [account.email]
  );

  if (existing.rows.length > 0) {
    const user = existing.rows[0];
    // Ensure seeded doctor account retains doctor role without touching other fields
    if (user.role !== account.role) {
      await pool.query('UPDATE users SET role = $1 WHERE id = $2', [
        account.role,
        user.id,
      ]);
    }
    console.log(`Demo ${account.role} already exists: ${account.email} (id: ${user.id})`);
    return user.id;
  }

  const passwordHash = await bcrypt.hash(account.password, 10);
  const inserted = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [account.name, account.email, passwordHash, account.role]
  );
  console.log(`Created demo ${account.role}: ${account.email} (id: ${inserted.rows[0].id})`);
  return inserted.rows[0].id;
}

async function seedDatabase() {
  await runMigrations();

  const patientId = await ensureUser(DEMO_USER);
  const doctorId = await ensureUser(DEMO_DOCTOR);

  // Assign demo patient to demo doctor (controlled seed, idempotent)
  const assignmentResult = await pool.query(
    `INSERT INTO doctor_patients (doctor_id, patient_id)
     VALUES ($1, $2)
     ON CONFLICT (doctor_id, patient_id) DO NOTHING
     RETURNING id`,
    [doctorId, patientId]
  );
  if (assignmentResult.rowCount > 0) {
    console.log(`Assigned ${DEMO_USER.email} to ${DEMO_DOCTOR.email}`);
  } else {
    console.log(`Assignment already exists: ${DEMO_DOCTOR.email} -> ${DEMO_USER.email}`);
  }

  const sampleReadings = buildSampleReadings();
  let insertedCount = 0;

  for (const item of sampleReadings) {
    const result = await pool.query(
      `INSERT INTO readings (user_id, reading_date, time_slot, glucose_value)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, reading_date, time_slot) DO NOTHING
       RETURNING id`,
      [patientId, item.dateStr, item.timeSlot, item.glucoseValue]
    );
    if (result.rowCount > 0) {
      insertedCount += 1;
    }
  }

  console.log(
    `Seed complete: ${insertedCount} new readings added (${sampleReadings.length - insertedCount} already existed).`
  );
  console.log(`Patient login: ${DEMO_USER.email} / ${DEMO_USER.password}`);
  console.log(`Doctor login:  ${DEMO_DOCTOR.email} / ${DEMO_DOCTOR.password}`);
}

if (require.main === module) {
  seedDatabase()
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}

module.exports = seedDatabase;
