import { TIME_SLOTS, getTodayString } from './dateUtils';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSignupForm({ name, email, password, confirmPassword }) {
  const errors = {};

  if (!name || !name.trim()) {
    errors.name = 'Please enter your full name.';
  } else if (name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters.';
  }

  if (!email || !email.trim()) {
    errors.email = 'Please enter your email address.';
  } else if (!EMAIL_REGEX.test(email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Please enter a password.';
  } else if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

export function validateLoginForm({ email, password }) {
  const errors = {};

  if (!email || !email.trim()) {
    errors.email = 'Please enter your email address.';
  } else if (!EMAIL_REGEX.test(email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Please enter your password.';
  }

  return errors;
}

export function validateReadingForm(
  { reading_date, time_slot, glucose_value },
  existingReadings = [],
  editingReadingId = null
) {
  const errors = {};

  if (!reading_date) {
    errors.reading_date = 'Please select a date.';
  } else if (reading_date > getTodayString()) {
    errors.reading_date = 'Date cannot be in the future.';
  }

  if (!time_slot || !TIME_SLOTS.includes(time_slot)) {
    errors.time_slot = 'Please select a time slot.';
  }

  const rawValue = String(glucose_value ?? '').trim();
  if (rawValue === '') {
    errors.glucose_value = 'Please enter a glucose value.';
  } else {
    const parsed = Number(rawValue);
    if (
      !/^-?\d+$/.test(rawValue) ||
      !Number.isInteger(parsed) ||
      parsed < 40 ||
      parsed > 600
    ) {
      errors.glucose_value = 'Value must be between 40 and 600 mg/dl.';
    }
  }

  // Client-side duplicate & daily max checks using loaded readings (also enforced on backend)
  if (reading_date && !errors.reading_date) {
    const othersForDate = existingReadings.filter(
      (item) =>
        item.reading_date === reading_date && item.id !== editingReadingId
    );

    if (othersForDate.length >= 4) {
      errors.reading_date = 'You can add only 4 readings per day.';
    } else if (
      time_slot &&
      othersForDate.some((item) => item.time_slot === time_slot)
    ) {
      errors.time_slot = `You already have an ${time_slot} reading for this date.`;
    }
  }

  return errors;
}
