import type { AttendanceStatus } from '../types/attendance';

// mentorLive Office Schedule Constants (Asia/Kolkata IST)
export const OFFICE_TIMEZONE = 'Asia/Kolkata';
export const OFFICE_OPEN_MINUTES = 10 * 60; // 10:00 AM
export const LATE_CUTOFF_MINUTES = 10 * 60 + 15; // 10:15 AM
export const LUNCH_START_MINUTES = 13 * 60; // 1:00 PM
export const LUNCH_END_MINUTES = 14 * 60; // 2:00 PM
export const OFFICE_CLOSE_MINUTES = 16 * 60; // 4:00 PM
export const NET_TARGET_MINUTES = 5 * 60; // 5 hours net (10 AM - 4 PM minus 1 PM - 2 PM lunch)

export interface IstDateParts {
  year: number;
  month: number;
  day: number;
  weekdayShort: string;
  weekdayLong: string;
  isSunday: boolean;
  hour24: number;
  minute: number;
  second: number;
  totalMinutes: number;
  totalSeconds: number;
}

export interface CheckInEligibility {
  allowed: boolean;
  code: 'OK' | 'SUNDAY' | 'BEFORE_OPEN' | 'AFTER_CLOSE';
  reason: string;
}

/**
 * Extract accurate calendar & wall-clock components in Asia/Kolkata (IST)
 * directly from a JavaScript Date instance using the browser's clock.
 */
export function getIstDateParts(date: Date): IstDateParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: OFFICE_TIMEZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  const year = Number.parseInt(getPart('year'), 10);
  const month = Number.parseInt(getPart('month'), 10);
  const day = Number.parseInt(getPart('day'), 10);
  const weekdayLong = getPart('weekday');
  const weekdayShort = weekdayLong.slice(0, 3);
  const rawHour = Number.parseInt(getPart('hour'), 10);
  const hour24 = rawHour === 24 ? 0 : rawHour;
  const minute = Number.parseInt(getPart('minute'), 10);
  const second = Number.parseInt(getPart('second'), 10);

  const totalMinutes = hour24 * 60 + minute;
  const totalSeconds = totalMinutes * 60 + second;

  return {
    year,
    month,
    day,
    weekdayShort,
    weekdayLong,
    isSunday: weekdayLong.toLowerCase() === 'sunday',
    hour24,
    minute,
    second,
    totalMinutes,
    totalSeconds,
  };
}

export function isSundayInIst(date: Date): boolean {
  return getIstDateParts(date).isSunday;
}

/**
 * Enforce mentorLive check-in time window:
 * - Sundays: disabled (weekly holiday)
 * - Before 10:00 AM IST: disabled
 * - After 4:00 PM IST: disabled
 * - 10:00 AM to 4:00 PM IST (Mon-Sat): allowed
 */
export function getCheckInEligibility(date: Date): CheckInEligibility {
  const ist = getIstDateParts(date);

  if (ist.isSunday) {
    return {
      allowed: false,
      code: 'SUNDAY',
      reason: 'Sunday is a weekly holiday. Check-in is disabled.',
    };
  }

  if (ist.totalSeconds < OFFICE_OPEN_MINUTES * 60) {
    return {
      allowed: false,
      code: 'BEFORE_OPEN',
      reason: 'Office opens at 10:00 AM IST. Check-in is not open yet.',
    };
  }

  if (ist.totalSeconds > OFFICE_CLOSE_MINUTES * 60) {
    return {
      allowed: false,
      code: 'AFTER_CLOSE',
      reason: 'Office closed at 4:00 PM IST. New check-ins are closed for today.',
    };
  }

  const isPresentWindow = ist.totalSeconds < LATE_CUTOFF_MINUTES * 60;
  return {
    allowed: true,
    code: 'OK',
    reason: isPresentWindow
      ? 'Within on-time window (Before 10:15 AM IST = Present).'
      : 'Late arrival window (At or after 10:15 AM IST = Late).',
  };
}

/**
 * Generate past working days (Monday-Saturday, skipping Sunday)
 * dynamically relative to the browser's current IST date.
 */
export function getRecentWorkingDays(
  referenceDate: Date,
  count: number
): Array<{
  shortDate: string;
  weekdayLong: string;
  weekdayShort: string;
  compactLabel: string;
}> {
  const results: Array<{
    shortDate: string;
    weekdayLong: string;
    weekdayShort: string;
    compactLabel: string;
  }> = [];

  let offsetDays = 1;
  while (results.length < count && offsetDays < 30) {
    const candidate = new Date(referenceDate.getTime() - offsetDays * 86_400_000);
    const ist = getIstDateParts(candidate);
    if (!ist.isSunday) {
      const shortDate = candidate.toLocaleDateString('en-US', {
        timeZone: OFFICE_TIMEZONE,
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      });
      const monthDay = candidate.toLocaleDateString('en-US', {
        timeZone: OFFICE_TIMEZONE,
        month: 'short',
        day: '2-digit',
      });
      results.push({
        shortDate,
        weekdayLong: ist.weekdayLong,
        weekdayShort: ist.weekdayShort,
        compactLabel: `${monthDay} (${ist.weekdayShort})`,
      });
    }
    offsetDays += 1;
  }

  return results;
}

/**
 * Generate upcoming working days (Monday-Saturday, skipping Sunday)
 * dynamically relative to the browser's current IST date.
 */
export function getUpcomingWorkingDays(
  referenceDate: Date,
  count: number
): Array<{
  shortDate: string;
  weekdayLong: string;
  weekdayShort: string;
}> {
  const results: Array<{
    shortDate: string;
    weekdayLong: string;
    weekdayShort: string;
  }> = [];

  let offsetDays = 1;
  while (results.length < count && offsetDays < 30) {
    const candidate = new Date(referenceDate.getTime() + offsetDays * 86_400_000);
    const ist = getIstDateParts(candidate);
    if (!ist.isSunday) {
      results.push({
        shortDate: formatIstShortDate(candidate),
        weekdayLong: ist.weekdayLong,
        weekdayShort: ist.weekdayShort,
      });
    }
    offsetDays += 1;
  }

  return results;
}

export function formatIstShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    timeZone: OFFICE_TIMEZONE,
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

export function formatIstIsoDate(date: Date): string {
  const { year, month, day } = getIstDateParts(date);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatIstHeaderDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    timeZone: OFFICE_TIMEZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatIstLongDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    timeZone: OFFICE_TIMEZONE,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatIstMonthYear(date: Date): string {
  return date.toLocaleDateString('en-US', {
    timeZone: OFFICE_TIMEZONE,
    month: 'long',
    year: 'numeric',
  });
}

export function formatIstShortMonthYear(date: Date): string {
  return date.toLocaleDateString('en-US', {
    timeZone: OFFICE_TIMEZONE,
    month: 'short',
    year: 'numeric',
  });
}

export function formatIstQuarterLabel(date: Date): string {
  const { year, month } = getIstDateParts(date);
  const quarter = Math.floor((month - 1) / 3) + 1;
  return `Q${quarter} ${year}`;
}

/**
 * Convert an IST calendar date + "10:08 AM" / "14:30" string into an exact Date instance.
 */
export function createIstDateAtTime(
  referenceDate: Date,
  timeStr: string | null
): Date | null {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return null;
  const isoDay = formatIstIsoDate(referenceDate);
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  return new Date(`${isoDay}T${hh}:${mm}:00+05:30`);
}

/**
 * Parse "10:08 AM" or "14:30" into minutes since midnight.
 */
export function parseTimeToMinutes(timeStr: string | null): number | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();

  const amPmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (amPmMatch) {
    let hours = Number.parseInt(amPmMatch[1], 10);
    const minutes = Number.parseInt(amPmMatch[2], 10);
    const period = amPmMatch[3].toUpperCase();
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  }

  const twentyFourMatch = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (twentyFourMatch) {
    const hours = Number.parseInt(twentyFourMatch[1], 10);
    const minutes = Number.parseInt(twentyFourMatch[2], 10);
    return hours * 60 + minutes;
  }

  return null;
}

/**
 * Convert "10:08 AM" to "10:08" for HTML <input type="time">.
 */
export function toInputTimeValue(timeStr: string | null): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return '';
  const hh = Math.floor(mins / 60);
  const mm = mins % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Convert "14:30" (or "10:08") from <input type="time"> into "02:30 PM".
 */
export function formatDisplayTimeFrom24h(time24: string): string | null {
  const mins = parseTimeToMinutes(time24);
  if (mins === null) return null;
  const hours24 = Math.floor(mins / 60);
  const minutes = mins % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
}

/**
 * Format a Date object in Asia/Kolkata (IST) display time e.g. "10:08 AM".
 */
export function formatIstShortTime(date: Date): string {
  const { hour24, minute } = getIstDateParts(date);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hours12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

export function formatIstClockTime(date: Date): string {
  const { hour24, minute, second } = getIstDateParts(date);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hours12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')} ${period}`;
}

export function getIstMinutesFromDate(date: Date): number {
  return getIstDateParts(date).totalMinutes;
}

/**
 * Classify Check-In status per mentorLive rules:
 * - Before 10:15 AM => Present
 * - At or after 10:15 AM => Late
 */
export function classifyCheckInStatus(checkInMinutes: number): 'Present' | 'Late' {
  return checkInMinutes < LATE_CUTOFF_MINUTES ? 'Present' : 'Late';
}

export function classifyCheckInDate(date: Date): 'Present' | 'Late' {
  const { totalSeconds } = getIstDateParts(date);
  return totalSeconds < LATE_CUTOFF_MINUTES * 60 ? 'Present' : 'Late';
}

/**
 * Calculate net working minutes between check-in and check-out,
 * excluding overlap with 1:00 PM - 2:00 PM lunch break.
 */
export function calculateNetWorkingMinutes(
  checkInStr: string | null,
  checkOutStr: string | null
): number {
  const start = parseTimeToMinutes(checkInStr);
  const end = parseTimeToMinutes(checkOutStr);
  if (start === null || end === null || end <= start) return 0;

  const rawMinutes = end - start;
  const lunchOverlap = Math.max(
    0,
    Math.min(end, LUNCH_END_MINUTES) - Math.max(start, LUNCH_START_MINUTES)
  );
  return Math.max(0, rawMinutes - lunchOverlap);
}

/**
 * Calculate net working seconds for a live shift timer,
 * excluding any overlap with 1:00 PM - 2:00 PM IST lunch break.
 */
export function calculateLiveNetWorkingSeconds(
  checkInDate: Date,
  currentDate: Date
): number {
  const rawSeconds = Math.max(
    0,
    Math.floor((currentDate.getTime() - checkInDate.getTime()) / 1000)
  );

  const startSec = getIstDateParts(checkInDate).totalSeconds;
  const endSec = getIstDateParts(currentDate).totalSeconds;
  if (endSec <= startSec) return rawSeconds;

  const lunchStartSec = LUNCH_START_MINUTES * 60;
  const lunchEndSec = LUNCH_END_MINUTES * 60;
  const lunchOverlapSec = Math.max(
    0,
    Math.min(endSec, lunchEndSec) - Math.max(startSec, lunchStartSec)
  );
  return Math.max(0, rawSeconds - lunchOverlapSec);
}

export function formatMinutesLabel(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

export function formatSecondsLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

/**
 * Derive status strictly from check-in & check-out times:
 * - Leave / Absent with no check-in => preserved
 * - No check-in => Absent
 * - Check-in without check-out => Incomplete
 * - Check-in + check-out => Present (<10:15 AM) or Late (>=10:15 AM)
 */
export function deriveStatusFromTimes(
  checkInStr: string | null,
  checkOutStr: string | null,
  explicitStatus?: AttendanceStatus
): AttendanceStatus {
  if (explicitStatus === 'Leave' && !checkInStr) {
    return 'Leave';
  }
  const inMin = parseTimeToMinutes(checkInStr);
  if (inMin === null) {
    return explicitStatus === 'Leave' ? 'Leave' : 'Absent';
  }
  if (!checkOutStr) return 'Incomplete';
  return classifyCheckInStatus(inMin);
}
