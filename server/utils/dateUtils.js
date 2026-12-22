/**
 * Format a Date object into a local 'YYYY-MM-DD' string.
 */
function formatDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Return today's date in the server's local timezone as 'YYYY-MM-DD'.
 */
function getTodayString() {
  return formatDateString(new Date());
}

/**
 * Validate that a string is a real calendar date in 'YYYY-MM-DD' format.
 */
function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);

  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

/**
 * Return true if the given 'YYYY-MM-DD' date is after today.
 */
function isFutureDate(dateStr) {
  return dateStr > getTodayString();
}

/**
 * Return the first day of the month for a given 'YYYY-MM-DD' string.
 */
function getMonthStart(dateStr) {
  const [year, month] = dateStr.split('-');
  return `${year}-${month}-01`;
}

/**
 * Return the start and end 'YYYY-MM-DD' strings and label for the calendar
 * month immediately before the given 'YYYY-MM-DD' date.
 */
function getPreviousMonthRange(dateStr) {
  const [year, month] = dateStr.split('-').map(Number);
  const firstOfPrevMonth = new Date(year, month - 2, 1);
  // Day 0 of the current month is the last day of the previous month
  const lastOfPrevMonth = new Date(year, month - 1, 0);

  const monthLabel = firstOfPrevMonth.toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return {
    startDate: formatDateString(firstOfPrevMonth),
    endDate: formatDateString(lastOfPrevMonth),
    monthLabel,
  };
}

module.exports = {
  formatDateString,
  getTodayString,
  isValidDateString,
  isFutureDate,
  getMonthStart,
  getPreviousMonthRange,
};
