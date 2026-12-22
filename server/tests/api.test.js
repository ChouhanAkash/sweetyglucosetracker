process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-for-sweety';

const request = require('supertest');
const app = require('../app');
const pool = require('../config/db');
const runMigrations = require('../database/migrate');
const { formatDateString, getTodayString } = require('../utils/dateUtils');

function daysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return formatDateString(date);
}

function getTomorrowString() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return formatDateString(date);
}

describe('Sweety API Integration Tests', () => {
  // Remote managed PostgreSQL (e.g., Neon) has higher per-query latency than localhost
  jest.setTimeout(20000);

  beforeAll(async () => {
    // Safety guard: ensure tests never run against the development database
    const { rows } = await pool.query('SELECT current_database() AS db');
    if (rows[0].db !== 'sweety_test_db') {
      throw new Error(
        `Refusing to run tests against database "${rows[0].db}". Expected "sweety_test_db".`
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

  async function registerAndGetAgent(userData = {}) {
    const agent = request.agent(app);
    const payload = {
      name: userData.name || 'Test User',
      email: userData.email || 'test@sweety.com',
      password: userData.password || 'Password123',
      confirmPassword: userData.confirmPassword || userData.password || 'Password123',
    };
    const res = await agent.post('/api/auth/register').send(payload);
    return { agent, res };
  }

  describe('Authentication', () => {
    test('registers a new user and sets an HTTP-only auth cookie without exposing password hash', async () => {
      const { res } = await registerAndGetAgent({
        name: 'Asha Patel',
        email: 'asha@example.com',
        password: 'StrongPassword1',
      });

      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({
        name: 'Asha Patel',
        email: 'asha@example.com',
      });
      expect(res.body.user.password_hash).toBeUndefined();
      expect(res.headers['set-cookie']).toBeDefined();
      expect(res.headers['set-cookie'][0]).toMatch(/sweety_token=/);
      expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    });

    test('rejects duplicate email registration', async () => {
      await registerAndGetAgent({ email: 'dup@example.com' });
      const res = await request(app).post('/api/auth/register').send({
        name: 'Another User',
        email: 'DUP@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      });

      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/already exists/i);
    });

    test('logs in with valid credentials and fetches /api/auth/me', async () => {
      await registerAndGetAgent({
        email: 'login@example.com',
        password: 'MyPassword123',
      });

      const agent = request.agent(app);
      const loginRes = await agent.post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'MyPassword123',
      });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user.email).toBe('login@example.com');
      expect(loginRes.body.user.password_hash).toBeUndefined();

      const meRes = await agent.get('/api/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('login@example.com');
    });

    test('rejects login with invalid credentials', async () => {
      await registerAndGetAgent({
        email: 'valid@example.com',
        password: 'CorrectPassword',
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'valid@example.com',
        password: 'WrongPassword',
      });

      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Invalid email or password.');
    });

    test('rejects unauthorized access to readings and reports', async () => {
      const readingsRes = await request(app).get('/api/readings');
      expect(readingsRes.status).toBe(401);

      const reportRes = await request(app).get('/api/reports/daily');
      expect(reportRes.status).toBe(401);

      const invalidTokenRes = await request(app)
        .get('/api/readings')
        .set('Cookie', ['sweety_token=invalid.jwt.token']);
      expect(invalidTokenRes.status).toBe(401);
    });

    test('returns JWT token on login/register and authenticates via Authorization Bearer header without cookies', async () => {
      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Bearer User',
        email: 'bearer@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      });
      expect(registerRes.status).toBe(201);
      expect(typeof registerRes.body.token).toBe('string');
      expect(registerRes.body.token.length).toBeGreaterThan(20);

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'bearer@example.com',
        password: 'Password123',
      });
      expect(loginRes.status).toBe(200);
      expect(typeof loginRes.body.token).toBe('string');
      const token = loginRes.body.token;

      // Authenticate strictly with Bearer header (no cookies)
      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('bearer@example.com');

      const readingsRes = await request(app)
        .get('/api/readings')
        .set('Authorization', `Bearer ${token}`);
      expect(readingsRes.status).toBe(200);
      expect(readingsRes.body.readings).toEqual([]);

      const reportRes = await request(app)
        .get('/api/reports/daily')
        .set('Authorization', `Bearer ${token}`);
      expect(reportRes.status).toBe(200);

      const badBearerRes = await request(app)
        .get('/api/readings')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(badBearerRes.status).toBe(401);
      expect(badBearerRes.body.message).toMatch(/invalid or expired/i);
    });
  });

  describe('Readings CRUD & Validations', () => {
    test('creates a valid reading and retrieves it', async () => {
      const { agent } = await registerAndGetAgent();
      const today = getTodayString();

      const createRes = await agent.post('/api/readings').send({
        reading_date: today,
        time_slot: 'Morning (fasting)',
        glucose_value: 98,
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.reading).toMatchObject({
        reading_date: today,
        time_slot: 'Morning (fasting)',
        glucose_value: 98,
      });

      const listRes = await agent.get('/api/readings');
      expect(listRes.status).toBe(200);
      expect(listRes.body.readings).toHaveLength(1);
    });

    test('rejects missing glucose value', async () => {
      const { agent } = await registerAndGetAgent();

      const res = await agent.post('/api/readings').send({
        reading_date: getTodayString(),
        time_slot: 'Morning (fasting)',
        glucose_value: '',
      });

      expect(res.status).toBe(400);
      expect(res.body.errors.glucose_value).toBe('Please enter a glucose value.');
    });

    test('rejects glucose values below 40', async () => {
      const { agent } = await registerAndGetAgent();

      const res = await agent.post('/api/readings').send({
        reading_date: getTodayString(),
        time_slot: 'Morning (fasting)',
        glucose_value: 39,
      });

      expect(res.status).toBe(400);
      expect(res.body.errors.glucose_value).toBe(
        'Value must be between 40 and 600 mg/dl.'
      );
    });

    test('rejects glucose values above 600 and decimal values', async () => {
      const { agent } = await registerAndGetAgent();

      const highRes = await agent.post('/api/readings').send({
        reading_date: getTodayString(),
        time_slot: 'Morning (fasting)',
        glucose_value: 601,
      });
      expect(highRes.status).toBe(400);
      expect(highRes.body.errors.glucose_value).toBe(
        'Value must be between 40 and 600 mg/dl.'
      );

      const decimalRes = await agent.post('/api/readings').send({
        reading_date: getTodayString(),
        time_slot: 'Morning (fasting)',
        glucose_value: 112.5,
      });
      expect(decimalRes.status).toBe(400);
      expect(decimalRes.body.errors.glucose_value).toBe(
        'Value must be between 40 and 600 mg/dl.'
      );
    });

    test('rejects duplicate time slot for the same date', async () => {
      const { agent } = await registerAndGetAgent();
      const today = getTodayString();

      await agent.post('/api/readings').send({
        reading_date: today,
        time_slot: 'After breakfast',
        glucose_value: 135,
      });

      const dupRes = await agent.post('/api/readings').send({
        reading_date: today,
        time_slot: 'After breakfast',
        glucose_value: 140,
      });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.message).toBe(
        'You already have an After breakfast reading for this date.'
      );
    });

    test('rejects future dates', async () => {
      const { agent } = await registerAndGetAgent();

      const res = await agent.post('/api/readings').send({
        reading_date: getTomorrowString(),
        time_slot: 'Morning (fasting)',
        glucose_value: 100,
      });

      expect(res.status).toBe(400);
      expect(res.body.errors.reading_date).toBe('Date cannot be in the future.');
    });

    test('prevents more than four readings per day', async () => {
      const { agent } = await registerAndGetAgent();
      const date = daysAgo(1);
      const slots = [
        'Morning (fasting)',
        'After breakfast',
        'After lunch',
        'After dinner',
      ];

      for (const slot of slots) {
        const res = await agent.post('/api/readings').send({
          reading_date: date,
          time_slot: slot,
          glucose_value: 120,
        });
        expect(res.status).toBe(201);
      }

      const fifthRes = await agent.post('/api/readings').send({
        reading_date: date,
        time_slot: 'Morning (fasting)',
        glucose_value: 115,
      });

      expect(fifthRes.status).toBe(400);
      expect(fifthRes.body.message).toBe('You can add only 4 readings per day.');
    });

    test('updates a reading without conflicting with itself, and deletes it', async () => {
      const { agent } = await registerAndGetAgent();
      const date = daysAgo(1);

      const createRes = await agent.post('/api/readings').send({
        reading_date: date,
        time_slot: 'After lunch',
        glucose_value: 130,
      });
      const readingId = createRes.body.reading.id;

      // Update glucose value while keeping same date and slot
      const updateRes = await agent.put(`/api/readings/${readingId}`).send({
        reading_date: date,
        time_slot: 'After lunch',
        glucose_value: 125,
      });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.reading.glucose_value).toBe(125);

      const deleteRes = await agent.delete(`/api/readings/${readingId}`);
      expect(deleteRes.status).toBe(200);

      const fetchRes = await agent.get(`/api/readings/${readingId}`);
      expect(fetchRes.status).toBe(404);
    });

    test('prevents one user from accessing or modifying another user reading', async () => {
      const { agent: userA } = await registerAndGetAgent({
        email: 'usera@example.com',
      });
      const { agent: userB } = await registerAndGetAgent({
        email: 'userb@example.com',
      });

      const created = await userA.post('/api/readings').send({
        reading_date: daysAgo(1),
        time_slot: 'Morning (fasting)',
        glucose_value: 95,
      });
      const readingId = created.body.reading.id;

      expect((await userB.get(`/api/readings/${readingId}`)).status).toBe(404);
      expect(
        (
          await userB.put(`/api/readings/${readingId}`).send({
            reading_date: daysAgo(1),
            time_slot: 'Morning (fasting)',
            glucose_value: 200,
          })
        ).status
      ).toBe(404);
      expect((await userB.delete(`/api/readings/${readingId}`)).status).toBe(404);
    });
  });

  describe('Reports', () => {
    test('calculates daily report accurately', async () => {
      const { agent } = await registerAndGetAgent();
      const targetDate = daysAgo(2);

      const entries = [
        { time_slot: 'Morning (fasting)', glucose_value: 95 },
        { time_slot: 'After breakfast', glucose_value: 140 },
        { time_slot: 'After lunch', glucose_value: 122 },
      ];

      for (const entry of entries) {
        await agent.post('/api/readings').send({
          reading_date: targetDate,
          ...entry,
        });
      }

      const res = await agent.get(`/api/reports/daily?date=${targetDate}`);
      expect(res.status).toBe(200);
      expect(res.body.date).toBe(targetDate);
      expect(res.body.count).toBe(3);
      expect(res.body.highest).toBe(140);
      expect(res.body.lowest).toBe(95);
      // (95 + 140 + 122) / 3 = 119.0
      expect(res.body.average).toBe(119);
      expect(res.body.readings).toHaveLength(3);
    });

    test('returns month-to-date and previous-month reports with correct boundaries', async () => {
      const { agent } = await registerAndGetAgent();

      // Use fixed historical dates in 2025 to verify February 28 boundary cleanly
      await agent.post('/api/readings').send({
        reading_date: '2025-02-01',
        time_slot: 'Morning (fasting)',
        glucose_value: 90,
      });
      await agent.post('/api/readings').send({
        reading_date: '2025-02-28',
        time_slot: 'After dinner',
        glucose_value: 130,
      });
      await agent.post('/api/readings').send({
        reading_date: '2025-03-01',
        time_slot: 'Morning (fasting)',
        glucose_value: 100,
      });
      await agent.post('/api/readings').send({
        reading_date: '2025-03-10',
        time_slot: 'After lunch',
        glucose_value: 150,
      });
      await agent.post('/api/readings').send({
        reading_date: '2025-03-20',
        time_slot: 'After dinner',
        glucose_value: 199,
      });

      const mtdRes = await agent.get(
        '/api/reports/month-to-date?date=2025-03-15'
      );
      expect(mtdRes.status).toBe(200);
      expect(mtdRes.body.start_date).toBe('2025-03-01');
      expect(mtdRes.body.end_date).toBe('2025-03-15');
      expect(mtdRes.body.count).toBe(2);
      expect(mtdRes.body.highest).toBe(150);
      expect(mtdRes.body.lowest).toBe(100);
      expect(mtdRes.body.average).toBe(125);

      const prevRes = await agent.get(
        '/api/reports/previous-month?date=2025-03-15'
      );
      expect(prevRes.status).toBe(200);
      expect(prevRes.body.start_date).toBe('2025-02-01');
      expect(prevRes.body.end_date).toBe('2025-02-28');
      expect(prevRes.body.count).toBe(2);
      expect(prevRes.body.highest).toBe(130);
      expect(prevRes.body.lowest).toBe(90);
      expect(prevRes.body.average).toBe(110);
    });
  });
});
