export const TIME_SLOTS = [
  'Morning (fasting)',
  'After breakfast',
  'After lunch',
  'After dinner',
];

/**
 * Returns today's date in the user's local timezone as 'YYYY-MM-DD'.
 */
export function getTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a 'YYYY-MM-DD' string into a readable date like 'Dec 21, 2026'.
 */
export function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Short chart label like 'Dec 21'.
 */
export function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Returns a friendly greeting based on the current hour.
 */
export function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Simple glucose classification badge helper for visual feedback.
 */
export function getGlucoseStatus(value, timeSlot) {
  if (value < 70) {
    return { label: 'Low', tone: 'low' };
  }
  const isFasting = timeSlot === 'Morning (fasting)';
  if (isFasting) {
    if (value <= 100) return { label: 'Normal', tone: 'normal' };
    if (value <= 125) return { label: 'Elevated', tone: 'elevated' };
    return { label: 'High', tone: 'high' };
  }
  if (value <= 140) return { label: 'Normal', tone: 'normal' };
  if (value <= 180) return { label: 'Elevated', tone: 'elevated' };
  return { label: 'High', tone: 'high' };
}

/**
 * Get initials (up to 2 letters) for user avatar badge.
 */
export function getInitials(name) {
  if (!name) return 'U';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}
