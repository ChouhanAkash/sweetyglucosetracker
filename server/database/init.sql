-- Sweety - Blood Glucose Tracker
-- Database Schema Initialization (safe & idempotent)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'doctor')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS readings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reading_date DATE NOT NULL,
  time_slot VARCHAR(30) NOT NULL CHECK (
    time_slot IN (
      'Morning (fasting)',
      'After breakfast',
      'After lunch',
      'After dinner'
    )
  ),
  glucose_value INTEGER NOT NULL CHECK (
    glucose_value >= 40 AND glucose_value <= 600
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_user_date_slot UNIQUE (user_id, reading_date, time_slot)
);

CREATE TABLE IF NOT EXISTS doctor_patients (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_doctor_patient UNIQUE (doctor_id, patient_id),
  CONSTRAINT different_doctor_patient CHECK (doctor_id <> patient_id)
);

CREATE TABLE IF NOT EXISTS reminder_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reminder_date DATE NOT NULL,
  reading_count INTEGER NOT NULL CHECK (reading_count >= 0 AND reading_count < 4),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_user_reminder_date UNIQUE (user_id, reminder_date)
);

CREATE INDEX IF NOT EXISTS idx_readings_user_id ON readings (user_id);
CREATE INDEX IF NOT EXISTS idx_readings_user_date ON readings (user_id, reading_date DESC);
CREATE INDEX IF NOT EXISTS idx_doctor_patients_doctor_id ON doctor_patients (doctor_id);
CREATE INDEX IF NOT EXISTS idx_doctor_patients_patient_id ON doctor_patients (patient_id);
CREATE INDEX IF NOT EXISTS idx_reminder_logs_user_date ON reminder_logs (user_id, reminder_date DESC);
