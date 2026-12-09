const DAY = 86_400_000;
const dayIndex = (d: Date) => Math.floor(d.getTime() / DAY); // UTC days; per-user time zones come later

/**
 * Consecutive days with at least one reading session, ending today
 * (or yesterday, so the streak isn't "broken" before you've read today).
 */
export function readingStreak(sessionDates: Date[], now = new Date()): number {
  const days = new Set(sessionDates.map(dayIndex));
  let day = dayIndex(now);
  if (!days.has(day)) day -= 1;
  let streak = 0;
  while (days.has(day)) {
    streak++;
    day--;
  }
  return streak;
}

export function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
