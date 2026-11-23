/**
 * Working days between two YYYY-MM-DD dates (inclusive): only working weekdays
 * (ISO 1=Mon..7=Sun) that are not holidays. Used for the leave-form ESTIMATE;
 * the database calculates the real number on submit.
 */
export function countWorkingDays(start: string, end: string, weekdays: number[], holidays: Set<string>): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start) return 0;
  let n = 0;
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`) && n < 400; t += 86400000) {
    const d = new Date(t);
    const iso = ((d.getUTCDay() + 6) % 7) + 1;
    if (weekdays.includes(iso) && !holidays.has(d.toISOString().slice(0, 10))) n++;
  }
  return n;
}
