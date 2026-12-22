const {
  TIME_SLOTS,
  MIN_GLUCOSE_VALUE,
  MAX_GLUCOSE_VALUE,
} = require('./constants');
const { isValidDateString, isFutureDate } = require('./dateUtils');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegisterInput({ name, email, password, confirmPassword }) {
  const errors = {};

  if (!name || typeof name !== 'string' || !name.trim()) {
    errors.name = 'Please enter your full name.';
  } else if (name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters.';
  } else if (name.trim().length > 100) {
    errors.name = 'Name must be under 100 characters.';
  }

  if (!email || typeof email !== 'string' || !email.trim()) {
    errors.email = 'Please enter your email address.';
  } else if (!EMAIL_REGEX.test(email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password || typeof password !== 'string') {
    errors.password = 'Please enter a password.';
  } else if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

function validateLoginInput({ email, password }) {
  const errors = {};

  if (!email || typeof email !== 'string' || !email.trim()) {
    errors.email = 'Please enter your email address.';
  } else if (!EMAIL_REGEX.test(email.trim())) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password || typeof password !== 'string') {
    errors.password = 'Please enter your password.';
  }

  return errors;
}

function validateReadingInput({ reading_date, time_slot, glucose_value }) {
  const errors = {};

  if (!reading_date || typeof reading_date !== 'string') {
    errors.reading_date = 'Please select a date.';
  } else if (!isValidDateString(reading_date)) {
    errors.reading_date = 'Please select a valid date (YYYY-MM-DD).';
  } else if (isFutureDate(reading_date)) {
    errors.reading_date = 'Date cannot be in the future.';
  }

  if (!time_slot || !TIME_SLOTS.includes(time_slot)) {
    errors.time_slot = 'Please select a valid time slot.';
  }

  if (
    glucose_value === undefined ||
    glucose_value === null ||
    String(glucose_value).trim() === ''
  ) {
    errors.glucose_value = 'Please enter a glucose value.';
  } else {
    const rawString = String(glucose_value).trim();
    const numericValue = Number(rawString);

    if (
      !Number.isInteger(numericValue) ||
      !/^-?\d+$/.test(rawString) ||
      numericValue < MIN_GLUCOSE_VALUE ||
      numericValue > MAX_GLUCOSE_VALUE
    ) {
      errors.glucose_value = 'Value must be between 40 and 600 mg/dl.';
    }
  }

  return errors;
}

function parsePositiveInt(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    return null;
  }
  const num = Number(str);
  return num > 0 && Number.isSafeInteger(num) ? num : null;
}

module.exports = {
  validateRegisterInput,
  validateLoginInput,
  validateReadingInput,
  parsePositiveInt,
};
