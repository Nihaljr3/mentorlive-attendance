/**
 * Late check-ins in one calendar month and the pay rule (CLAUDE.md, step 9):
 * every `perHalfDay` lates (default 3) deduct half a day; leftovers do not carry over.
 * 3-5 lates = 0.5 day, 6-8 = 1 day, and so on.
 */
export function lateDeduction(lates: number, perHalfDay: number): { deductedDays: number; untilNext: number } {
  const per = Math.max(1, Math.floor(perHalfDay));
  const n = Math.max(0, Math.floor(lates));
  return { deductedDays: Math.floor(n / per) * 0.5, untilNext: per - (n % per) };
}
