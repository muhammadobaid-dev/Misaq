/**
 * Format a Date object as a local YYYY-MM-DD string.
 *
 * Use this for ALL calendar dates (date of birth, anniversary, etc.) where
 * you want the date as the user sees it in their local timezone.
 *
 * DO NOT use toISOString().split('T')[0] for calendar dates — that converts
 * to UTC first and can shift the date by one day. For a user in Pakistan
 * (UTC+5), midnight April 10 local becomes April 9 UTC, and the ISO string
 * shows "2007-04-09".
 *
 * This function uses local date components instead, so April 10 local
 * always serializes as "2007-04-10".
 */
export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0'); // getMonth is 0-indexed
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parse a YYYY-MM-DD string into a Date object representing midnight LOCAL time.
 *
 * Use this when reading a date_of_birth string from the database and you need
 * a Date object for a date picker or display.
 *
 * DO NOT use new Date('2007-04-10') directly — that string is interpreted as
 * UTC midnight, which becomes 5am April 10 in Pakistan or 7pm April 9 in
 * Hawaii. This function uses the Date constructor with explicit local components
 * so the resulting Date is always midnight April 10 in the user's local time.
 */
export function parseLocalDate(dateString: string): Date {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day); // month is 0-indexed
}
