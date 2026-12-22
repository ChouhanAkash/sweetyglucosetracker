-- Safe, idempotent migration for Sweety bonus features.
-- Never drops tables or deletes existing data.

-- 1. Add role column to users (existing users default to 'patient')
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'patient';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_role_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_role_check CHECK (role IN ('patient', 'doctor'));
  END IF;
END $$;

-- 2. Doctor-patient assignment table
CREATE TABLE IF NOT EXISTS doctor_patients (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_doctor_patient UNIQUE (doctor_id, patient_id),
  CONSTRAINT different_doctor_patient CHECK (doctor_id <> patient_id)
);

CREATE INDEX IF NOT EXISTS idx_doctor_patients_doctor_id
  ON doctor_patients (doctor_id);
CREATE INDEX IF NOT EXISTS idx_doctor_patients_patient_id
  ON doctor_patients (patient_id);

-- 3. Daily reminder logs table (for BullMQ background job)
CREATE TABLE IF NOT EXISTS reminder_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reminder_date DATE NOT NULL,
  reading_count INTEGER NOT NULL CHECK (reading_count >= 0 AND reading_count < 4),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_user_reminder_date UNIQUE (user_id, reminder_date)
);

CREATE INDEX IF NOT EXISTS idx_reminder_logs_user_date
  ON reminder_logs (user_id, reminder_date DESC);
