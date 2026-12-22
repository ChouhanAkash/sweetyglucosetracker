# Sweety – Blood Glucose Tracker

Sweety is a full-stack blood glucose tracking web application built with React (Vite), Node.js, Express, PostgreSQL, Redis, BullMQ, and Docker.

It includes **all core assignment features** plus **all six optional bonus features** while keeping the architecture simple, readable, and beginner-friendly.

---

## Core Features

- **Authentication & Security:** Signup, login, logout, `bcryptjs` password hashing, HTTP-only JWT cookies (`sweety_token`), protected routes, and strict user-scoped SQL queries.
- **Dashboard:** Time-aware greeting, Today's Summary cards (Readings, Average, Highest, Lowest), Add/Edit reading modal, Delete confirmation modal, and friendly empty states.
- **Reading Validations (Frontend + Backend + PostgreSQL):**
  - Glucose value required.
  - Whole number between `40` and `600` mg/dL.
  - Maximum `4` readings per day.
  - One reading per time slot per day (enforced via PostgreSQL `UNIQUE` constraint).
  - Future dates disallowed.
  - Editing an existing reading never conflicts with itself.
- **Reports:** Date picker with **Daily**, **Month-to-Date**, and **Previous Month** summaries calculated directly from PostgreSQL (handling varying month lengths including February).

---

## Optional Bonus Features Implemented

1. **Pagination (`GET /api/readings?page=1&limit=20`)**
   - Default `page = 1`, `limit = 20`, maximum `limit = 100`.
   - Returns `{ readings, pagination: { page, limit, totalRecords, totalPages } }`.
   - SQL `LIMIT` and `OFFSET`, ordered by `reading_date DESC, created_at DESC`.
   - React **Previous / Next** pagination bar with disabled states and page counts.
2. **Monthly Glucose Chart (Recharts)**
   - Responsive line chart on the Reports and Doctor Portal pages using real PostgreSQL data.
   - Displays each time slot as a separate colored line series so multiple readings on the same date appear as distinct points.
   - Interactive tooltips (date, time slot, mg/dL), legend, and friendly empty state.
3. **Docker & Docker Compose**
   - Multi-stage Nginx frontend Dockerfile, Node backend Dockerfile, and `.dockerignore` files.
   - `docker-compose.yml` with `postgres`, `redis`, `backend`, `worker`, and `frontend` services, health checks, persistent volumes, and bridge networking.
4. **Redis Report Caching (`ioredis`)**
   - Caches daily, month-to-date, and previous-month reports for **5 minutes** (`300s`).
   - Keys are strictly scoped per user: `sweety:report:user:{userId}:{reportType}:{date}`.
   - Automatically invalidates only the affected user's cache on reading create, update, or delete.
   - Exposes `X-Cache: HIT | MISS | BYPASS` header.
   - Never caches authentication responses.
   - Gracefully falls back to PostgreSQL if Redis is offline or disabled.
5. **BullMQ Daily Reminder Worker**
   - Standalone worker (`server/jobs/reminderWorker.js`) scheduled daily via `REMINDER_CRON` (default `0 20 * * *`).
   - Logs reminders into PostgreSQL `reminder_logs` for **patient** users with fewer than `4` readings on that date.
   - Unique database constraint `(user_id, reminder_date)` prevents duplicate reminders.
   - Does not send real emails or push notifications.
6. **Doctor Role (Read-Only Portal)**
   - `users.role` supports `patient` (default on signup) and `doctor` (seeded only, never exposed on public signup).
   - `doctor_patients` table controls doctor-patient assignments.
   - Protected read-only endpoints under `/api/doctor/*` verify both doctor role and explicit patient assignment:
     - `GET /api/doctor/patients`
     - `GET /api/doctor/patients/:patientId/readings`
     - `GET /api/doctor/patients/:patientId/reports/daily?date=YYYY-MM-DD`
     - `GET /api/doctor/patients/:patientId/reports/month-to-date?date=YYYY-MM-DD`
     - `GET /api/doctor/patients/:patientId/reports/previous-month?date=YYYY-MM-DD`
   - Doctors cannot create, update, or delete patient readings (`403 Forbidden`).

---

## Project Structure

```text
sweetyassignment/
├── client/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── src/
│   │   ├── __tests__/      # Vitest + React Testing Library tests
│   │   ├── components/     # Navbar, Pagination, MonthlyReadingsChart, SummaryCard, ReadingModal, ConfirmModal, ProtectedRoute
│   │   ├── context/        # AuthContext, ToastContext
│   │   ├── pages/          # LoginPage, SignupPage, DashboardPage, ReportsPage, DoctorDashboardPage
│   │   ├── services/       # Axios API client (auth, readings, reports, doctor)
│   │   ├── styles/         # variables.css, global.css
│   │   └── utils/          # dateUtils.js, validation.js
│   └── vite.config.js
├── server/
│   ├── Dockerfile
│   ├── config/             # db.js (pooled PostgreSQL + TLS), redis.js (ioredis)
│   ├── controllers/        # auth, readings, reports, doctor
│   ├── database/           # init.sql, init.js, migrate.js, seed.js, migrations/
│   ├── jobs/               # reminderJob.js, reminderWorker.js (BullMQ)
│   ├── middleware/         # authMiddleware.js (JWT + requireRole), errorHandler.js
│   ├── routes/             # auth, readings, reports, doctor
│   ├── tests/              # Jest + Supertest tests (api.test.js, bonus.test.js)
│   └── utils/              # cache.js, constants.js, dateUtils.js, validators.js
├── docker-compose.yml
├── .dockerignore
├── .env.example
└── README.md
```

---

## Demo Credentials

After running `npm run db:seed` (controlled, idempotent):

| Role | Name | Email | Password |
| :--- | :--- | :--- | :--- |
| **Patient** | Sweety Sharma | `demo@sweety.com` | `Sweety@123` |
| **Doctor** | Dr. Arjun Mehta | `doctor@sweety.com` | `Doctor@123` |

`doctor@sweety.com` is assigned to view `demo@sweety.com`.

---

## Local Setup (Without Docker)

### 1. Environment Variables

Copy `.env.example` to `server/.env` and set your PostgreSQL URLs and a random `JWT_SECRET`:

```bash
cp .env.example server/.env
```

Key environment variables:
- `PORT` (default `5001`)
- `CLIENT_URL` (default `http://localhost:5174`)
- `DATABASE_URL` (application database, e.g., Neon `sweety_db`)
- `TEST_DATABASE_URL` (isolated test database, e.g., Neon `sweety_test_db`)
- `JWT_SECRET`, `JWT_EXPIRES_IN`
- `REDIS_ENABLED` (`true`/`false`), `REDIS_URL` (default `redis://localhost:6379`)
- `REPORT_CACHE_TTL_SECONDS` (default `300`)
- `REMINDER_CRON` (default `0 20 * * *`), `REMINDER_RUN_ON_START` (`false`)

### 2. Install Dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 3. Run Database Migrations & Seed

Migrations are safe and idempotent (they never drop tables or delete existing readings):

```bash
cd server
npm run db:migrate
npm run db:seed
```

To also ensure the test database schema is up to date:

```bash
cd server
NODE_ENV=test npm run db:migrate
```

### 4. Start the App

**Backend API (`http://localhost:5001`):**
```bash
cd server
npm run dev
```

**Frontend App (`http://localhost:5174`):**
```bash
cd client
npm run dev
```

### 5. Optional: Redis & Background Worker

If Redis is not running locally, the API gracefully falls back to PostgreSQL (`X-Cache: BYPASS`).

To enable Redis caching and the BullMQ reminder worker locally:

```bash
# Start Redis (e.g., via Homebrew or Docker)
redis-server

# In a separate terminal, start the BullMQ worker
cd server
npm run worker
```

Set `REMINDER_RUN_ON_START=true` in `server/.env` if you want the worker to run an immediate reminder check on startup.

---

## Docker Setup

Start PostgreSQL, Redis, backend API, BullMQ worker, and Nginx-served frontend with one command:

```bash
docker compose up --build
```

- **Frontend:** `http://localhost:5174`
- **Backend API:** `http://localhost:5001`
- **PostgreSQL:** `localhost:5432` (persisted via `postgres_data` volume)
- **Redis:** `localhost:6379` (persisted via `redis_data` volume)

Seed demo patient and doctor accounts inside the running container:

```bash
docker compose exec backend npm run db:seed
```

Stop containers (keeping database data):

```bash
docker compose down
```

Stop containers and reset local Docker database & Redis volumes:

```bash
docker compose down -v
```

*(Note: Never put real passwords or JWT secrets in Dockerfiles; pass overrides via environment variables or a local `.env` file.)*

---

## Running Tests

**Backend tests (Jest + Supertest against `TEST_DATABASE_URL`):**

```bash
cd server
npm test
```

Includes a safety guard refusing to run unless connected to `sweety_test_db`.

**Frontend tests (Vitest + React Testing Library):**

```bash
cd client
npm test
```

---

## Known Limitations & Future Improvements

- `reminder_logs` records reminders in PostgreSQL without sending real emails or push notifications (ready to plug in SendGrid/SES later).
- Doctor-patient assignments are managed via the controlled seed script rather than an admin UI.
- Redis caching uses `ioredis` with a 5-minute TTL; if Redis is unavailable, all report endpoints safely fall back to PostgreSQL.
- In-memory rate limiting / Helmet security headers and CSV/PDF report exports would be natural next steps for production.
