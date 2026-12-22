process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-for-sweety';

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../app');
const pool = require('../config/db');
const runMigrations = require('../database/migrate');
const { formatDateString } = require('../utils/dateUtils');
const cache = require('../utils/cache');
const { processDailyReminders } = require('../jobs/reminderJob');

function daysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return formatDateString(date);
}

describe('Sweety Bonus Features Tests', () => {
  jest.setTimeout(25000);

  beforeAll(async () => {
    const { rows } = await pool.query('SELECT current_database() AS db');
    if (rows[0].db !== 'sweety_test_db') {
      throw new Error(
        `Refusing to run bonus tests against "${rows[0].db}". Expected "sweety_test_db".`
      );
    }
    await runMigrations();
  });

  beforeEach(async () => {
    await pool.query(
      'TRUNCATE TABLE reminder_logs, doctor_patients, readings, users RESTART IDENTITY CASCADE'
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createUser({ name, email, password = 'Password123', role = 'patient' }) {
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role`,
      [name, email, passwordHash, role]
    );
    return result.rows[0];
  }

  async function loginAgent(email, password = 'Password123') {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    return { agent, user: res.body.user };
  }

  describe('Bonus 1: Pagination', () => {
    test('returns default pagination (page=1, limit=20) and supports custom page/limit', async () => {
      const patient = await createUser({ name: 'Page User', email: 'page@example.com' });
      const otherPatient = await createUser({ name: 'Other User', email: 'other@example.com' });

      // Insert 25 readings across 7 days for patient, and 2 for otherPatient
      const values = [];
      const params = [];
      let idx = 1;
      const slots = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];

      for (let i = 0; i < 25; i += 1) {
        const dayOffset = Math.floor(i / 4) + 1;
        const slot = slots[i % 4];
        values.push(`($${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3})`);
        params.push(patient.id, daysAgo(dayOffset), slot, 100 + i);
        idx += 4;
      }
      await pool.query(
        `INSERT INTO readings (user_id, reading_date, time_slot, glucose_value) VALUES ${values.join(', ')}`,
        params
      );

      await pool.query(
        `INSERT INTO readings (user_id, reading_date, time_slot, glucose_value)
         VALUES ($1, $2, 'Morning (fasting)', 95), ($1, $3, 'After lunch', 120)`,
        [otherPatient.id, daysAgo(1), daysAgo(1)]
      );

      const { agent } = await loginAgent('page@example.com');

      const defaultRes = await agent.get('/api/readings');
      expect(defaultRes.status).toBe(200);
      expect(defaultRes.body.readings).toHaveLength(20);
      expect(defaultRes.body.pagination).toEqual({
        page: 1,
        limit: 20,
        totalRecords: 25,
        totalPages: 2,
      });

      const page2Res = await agent.get('/api/readings?page=2&limit=10');
      expect(page2Res.status).toBe(200);
      expect(page2Res.body.readings).toHaveLength(10);
      expect(page2Res.body.pagination).toEqual({
        page: 2,
        limit: 10,
        totalRecords: 25,
        totalPages: 3,
      });

      // Every returned record belongs strictly to the authenticated user
      expect(page2Res.body.readings.every((r) => r.user_id === patient.id)).toBe(true);
    });

    test('validates maximum limit (100) and invalid page values', async () => {
      await createUser({ name: 'Val User', email: 'val@example.com' });
      const { agent } = await loginAgent('val@example.com');

      const overMax = await agent.get('/api/readings?limit=101');
      expect(overMax.status).toBe(400);
      expect(overMax.body.message).toMatch(/between 1 and 100/i);

      const zeroPage = await agent.get('/api/readings?page=0');
      expect(zeroPage.status).toBe(400);

      const badLimit = await agent.get('/api/readings?limit=abc');
      expect(badLimit.status).toBe(400);
    });
  });

  describe('Bonus 4: Redis Report Caching', () => {
    function createMockRedis() {
      const store = new Map();
      return {
        status: 'ready',
        store,
        async get(key) {
          return store.has(key) ? store.get(key) : null;
        },
        async set(key, value, mode, ttl) {
          store.set(key, value);
          this.lastTtl = ttl;
          return 'OK';
        },
        async scan(cursor, matchArg, pattern) {
          const prefix = pattern.replace(/\*$/, '');
          const keys = Array.from(store.keys()).filter((k) => k.startsWith(prefix));
          return ['0', keys];
        },
        async del(...keys) {
          let count = 0;
          for (const key of keys) {
            if (store.delete(key)) count += 1;
          }
          return count;
        },
      };
    }

    test('supports cache miss, cache hit, 5-min TTL, and user-isolated invalidation', async () => {
      const mockRedis = createMockRedis();
      const keyUser1 = cache.buildReportCacheKey(1, 'daily', '2026-12-21');
      const keyUser2 = cache.buildReportCacheKey(2, 'daily', '2026-12-21');

      expect(keyUser1).not.toBe(keyUser2);

      // Cache miss initially
      expect(await cache.getCachedJson(keyUser1, mockRedis)).toBeNull();

      // Write with 5-minute TTL (300s)
      const reportPayload = { date: '2026-12-21', count: 2, average: 112.5 };
      const wrote = await cache.setCachedJson(keyUser1, reportPayload, 300, mockRedis);
      expect(wrote).toBe(true);
      expect(mockRedis.lastTtl).toBe(300);

      // Also store another user's cached report
      await cache.setCachedJson(keyUser2, { date: '2026-12-21', count: 1 }, 300, mockRedis);

      // Cache hit for user 1
      expect(await cache.getCachedJson(keyUser1, mockRedis)).toEqual(reportPayload);

      // Invalidate user 1 -> leaves user 2 untouched
      const deleted = await cache.invalidateUserReportCache(1, mockRedis);
      expect(deleted).toBe(1);
      expect(await cache.getCachedJson(keyUser1, mockRedis)).toBeNull();
      expect(await cache.getCachedJson(keyUser2, mockRedis)).toEqual({
        date: '2026-12-21',
        count: 1,
      });
    });

    test('gracefully falls back when Redis throws errors or is unavailable', async () => {
      const brokenRedis = {
        status: 'ready',
        get: async () => {
          throw new Error('Redis connection reset');
        },
        set: async () => {
          throw new Error('Redis read-only');
        },
        scan: async () => {
          throw new Error('Redis down');
        },
      };

      expect(await cache.getCachedJson('any-key', brokenRedis)).toBeNull();
      expect(await cache.setCachedJson('any-key', { ok: true }, 300, brokenRedis)).toBe(false);
      expect(await cache.invalidateUserReportCache(1, brokenRedis)).toBe(0);

      // Also safe when client is null (Redis disabled/offline)
      expect(await cache.getCachedJson('any-key', null)).toBeNull();
      expect(await cache.setCachedJson('any-key', { ok: true }, 300, null)).toBe(false);
    });
  });

  describe('Bonus 5: BullMQ Daily Reminder Job Logic', () => {
    test('logs reminders for patients with <4 readings, skips >=4 & doctors, prevents duplicates', async () => {
      const date = daysAgo(1);
      const patientFew = await createUser({
        name: 'Few Readings',
        email: 'few@example.com',
        role: 'patient',
      });
      const patientFull = await createUser({
        name: 'Full Readings',
        email: 'full@example.com',
        role: 'patient',
      });
      await createUser({
        name: 'Dr. Ignore',
        email: 'doc@example.com',
        role: 'doctor',
      });

      // patientFew has 2 readings
      await pool.query(
        `INSERT INTO readings (user_id, reading_date, time_slot, glucose_value)
         VALUES ($1, $2, 'Morning (fasting)', 95), ($1, $2, 'After lunch', 120)`,
        [patientFew.id, date]
      );

      // patientFull has all 4 readings
      await pool.query(
        `INSERT INTO readings (user_id, reading_date, time_slot, glucose_value)
         VALUES
           ($1, $2, 'Morning (fasting)', 90),
           ($1, $2, 'After breakfast', 130),
           ($1, $2, 'After lunch', 125),
           ($1, $2, 'After dinner', 115)`,
        [patientFull.id, date]
      );

      // First run creates 1 reminder log (only patientFew)
      const firstRun = await processDailyReminders(date);
      expect(firstRun).toEqual({
        date,
        eligibleCount: 1,
        createdCount: 1,
        skippedCount: 0,
      });

      // Second run skips duplicate via UNIQUE constraint
      const secondRun = await processDailyReminders(date);
      expect(secondRun).toEqual({
        date,
        eligibleCount: 1,
        createdCount: 0,
        skippedCount: 1,
      });

      const logs = await pool.query('SELECT user_id, reading_count FROM reminder_logs');
      expect(logs.rows).toEqual([{ user_id: patientFew.id, reading_count: 2 }]);
    });
  });

  describe('Bonus 6: Doctor Role & Authorization', () => {
    test('enforces role assignment, patient access boundaries, and read-only rules', async () => {
      // Public signup always assigns 'patient' even if client attempts role='doctor'
      const signupRes = await request(app).post('/api/auth/register').send({
        name: 'Regular Patient',
        email: 'signup@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'doctor',
      });
      expect(signupRes.status).toBe(201);
      expect(signupRes.body.user.role).toBe('patient');

      const doctor = await createUser({
        name: 'Dr. Arjun',
        email: 'doctor@example.com',
        role: 'doctor',
      });
      const assignedPatient = await createUser({
        name: 'Assigned Patient',
        email: 'assigned@example.com',
        role: 'patient',
      });
      const unassignedPatient = await createUser({
        name: 'Unassigned Patient',
        email: 'unassigned@example.com',
        role: 'patient',
      });

      await pool.query(
        'INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2)',
        [doctor.id, assignedPatient.id]
      );

      const date = daysAgo(1);
      await pool.query(
        `INSERT INTO readings (user_id, reading_date, time_slot, glucose_value)
         VALUES ($1, $2, 'Morning (fasting)', 96), ($3, $2, 'Morning (fasting)', 140)`,
        [assignedPatient.id, date, unassignedPatient.id]
      );

      const { agent: doctorAgent } = await loginAgent('doctor@example.com');
      const { agent: patientAgent } = await loginAgent('assigned@example.com');

      // Doctor sees only assigned patients
      const patientsRes = await doctorAgent.get('/api/doctor/patients');
      expect(patientsRes.status).toBe(200);
      expect(patientsRes.body.patients).toHaveLength(1);
      expect(patientsRes.body.patients[0].id).toBe(assignedPatient.id);

      // Doctor can view assigned patient's readings & reports (including monthly readings for chart)
      const readingsRes = await doctorAgent.get(
        `/api/doctor/patients/${assignedPatient.id}/readings`
      );
      expect(readingsRes.status).toBe(200);
      expect(readingsRes.body.readings).toHaveLength(1);

      const dailyRes = await doctorAgent.get(
        `/api/doctor/patients/${assignedPatient.id}/reports/daily?date=${date}`
      );
      expect(dailyRes.status).toBe(200);
      expect(dailyRes.body.average).toBe(96);

      const mtdRes = await doctorAgent.get(
        `/api/doctor/patients/${assignedPatient.id}/reports/month-to-date?date=${date}`
      );
      expect(mtdRes.status).toBe(200);
      expect(mtdRes.body.readings).toHaveLength(1);

      // Doctor CANNOT access unassigned patient
      expect(
        (await doctorAgent.get(`/api/doctor/patients/${unassignedPatient.id}/readings`)).status
      ).toBe(403);
      expect(
        (await doctorAgent.get(`/api/doctor/patients/${unassignedPatient.id}/reports/daily`)).status
      ).toBe(403);

      // Doctor CANNOT create, update, or delete readings
      expect(
        (
          await doctorAgent.post('/api/readings').send({
            reading_date: date,
            time_slot: 'After lunch',
            glucose_value: 120,
          })
        ).status
      ).toBe(403);

      // Patient CANNOT access doctor endpoints
      expect((await patientAgent.get('/api/doctor/patients')).status).toBe(403);
      expect(
        (await patientAgent.get(`/api/doctor/patients/${assignedPatient.id}/readings`)).status
      ).toBe(403);
    });
  });
});
