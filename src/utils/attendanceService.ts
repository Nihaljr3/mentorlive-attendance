import type { Session } from '@supabase/supabase-js';
import type {
  AttendanceDbStatus,
  AttendanceRecordRow,
  AttendanceSettings,
  AttendanceStatus,
  CompanyHoliday,
  Department,
  EmployeeHistoryRecord,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  RegularizationRequest,
  RegularizationType,
  SubmitLeavePayload,
  UserRole,
} from '../types/attendance';
import { DEFAULT_SETTINGS, OFFICE_CONFIG } from '../data/mockData';
import {
  calculateLiveNetWorkingSeconds,
  classifyCheckInDate,
  formatIstShortDate,
  formatIstShortTime,
  formatMinutesLabel,
  getIstDateParts,
} from './attendanceUtils';
import { supabase } from './supabase';

const RECOVERY_SESSION_STORAGE_KEY = 'mentorlive_password_recovery';

const ATTENDANCE_SELECT_COLUMNS =
  'id, user_id, attendance_date, check_in_at, check_out_at, status, check_in_ip, check_out_ip, created_at, updated_at';

export type AttendanceServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

interface RawAttendanceRow {
  id: unknown;
  user_id: unknown;
  attendance_date: unknown;
  check_in_at: unknown;
  check_out_at: unknown;
  status: unknown;
  check_in_ip?: unknown;
  check_out_ip?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
}

interface CheckInFunctionResponse {
  success?: boolean;
  attendance?: RawAttendanceRow;
  arrival_status?: string;
  error?: string;
  message?: string;
}

interface CheckOutFunctionResponse {
  success?: boolean;
  attendance?: RawAttendanceRow;
  error?: string;
  message?: string;
}

function hasRecoveryStorageFlag(): boolean {
  try {
    return window.sessionStorage.getItem(RECOVERY_SESSION_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const binary = window.atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function isRecoveryJwtSession(session: Session | null | undefined): boolean {
  if (!session?.access_token) return false;
  const payload = decodeJwtPayload(session.access_token);
  if (!payload || !Array.isArray(payload.amr)) return false;
  return payload.amr.some(
    (entry) =>
      typeof entry === 'object' &&
      entry !== null &&
      (entry as { method?: unknown }).method === 'recovery'
  );
}

async function extractFunctionErrorMessage(
  error: unknown,
  fallbackMessage: string
): Promise<string> {
  if (error && typeof error === 'object') {
    const maybeContext = (error as { context?: unknown }).context;
    if (maybeContext instanceof Response) {
      try {
        const cloned = maybeContext.clone();
        const body = (await cloned.json()) as {
          error?: unknown;
          message?: unknown;
        };
        if (typeof body.error === 'string' && body.error.trim()) {
          return body.error;
        }
        if (typeof body.message === 'string' && body.message.trim()) {
          return body.message;
        }
      } catch {
        // Response body was not JSON; fall back to error.message
      }
    }
    const maybeMessage = (error as { message?: unknown }).message;
    if (typeof maybeMessage === 'string' && maybeMessage.trim()) {
      return maybeMessage;
    }
  }
  return fallbackMessage;
}

function normalizeDbStatus(value: unknown): AttendanceDbStatus {
  if (
    value === 'present' ||
    value === 'late' ||
    value === 'incomplete' ||
    value === 'half_day'
  ) {
    return value;
  }
  return 'incomplete';
}

function normalizeAttendanceRow(raw: RawAttendanceRow): AttendanceRecordRow | null {
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.user_id !== 'string' ||
    !raw.user_id.trim() ||
    typeof raw.attendance_date !== 'string' ||
    !raw.attendance_date.trim()
  ) {
    return null;
  }

  return {
    id: raw.id,
    user_id: raw.user_id,
    attendance_date: raw.attendance_date.slice(0, 10),
    check_in_at: typeof raw.check_in_at === 'string' ? raw.check_in_at : null,
    check_out_at: typeof raw.check_out_at === 'string' ? raw.check_out_at : null,
    status: normalizeDbStatus(raw.status),
    check_in_ip: typeof raw.check_in_ip === 'string' ? raw.check_in_ip : null,
    check_out_ip: typeof raw.check_out_ip === 'string' ? raw.check_out_ip : null,
    created_at:
      typeof raw.created_at === 'string' ? raw.created_at : new Date(0).toISOString(),
    updated_at:
      typeof raw.updated_at === 'string' ? raw.updated_at : new Date(0).toISOString(),
  };
}

export async function verifyActiveAuthenticatedUser(): Promise<
  { ok: true; userId: string; role: UserRole } | { ok: false; error: string }
> {
  if (hasRecoveryStorageFlag()) {
    return {
      ok: false,
      error: 'Complete or cancel password recovery before accessing attendance.',
    };
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session) {
    return {
      ok: false,
      error: 'Authentication required. Please sign in to continue.',
    };
  }

  if (isRecoveryJwtSession(sessionData.session)) {
    return {
      ok: false,
      error: 'Password recovery sessions cannot access attendance.',
    };
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return {
      ok: false,
      error: userError?.message || 'Unable to verify your authenticated session.',
    };
  }

  const authUser = userData.user;
  const { data: profileData, error: profileError } = await supabase
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', authUser.id)
    .maybeSingle();

  if (profileError || !profileData) {
    return {
      ok: false,
      error: profileError?.message || 'Verified employee profile not found.',
    };
  }

  const raw = profileData as { id?: unknown; role?: unknown; is_active?: unknown };
  if (raw.id !== authUser.id) {
    return { ok: false, error: 'Profile verification mismatch. Access denied.' };
  }
  if (raw.is_active !== true) {
    return { ok: false, error: 'Your account is inactive. Access denied.' };
  }
  if (raw.role !== 'admin' && raw.role !== 'employee') {
    return { ok: false, error: 'Account role is invalid. Access denied.' };
  }

  return { ok: true, userId: authUser.id, role: raw.role };
}

export async function fetchOwnAttendanceRecords(): Promise<
  AttendanceServiceResult<AttendanceRecordRow[]>
> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Internet connection required to sync attendance history.',
    };
  }

  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  const { data, error } = await supabase
    .from('attendance')
    .select(ATTENDANCE_SELECT_COLUMNS)
    .eq('user_id', authCheck.userId)
    .order('attendance_date', { ascending: false })
    .limit(90);

  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to load your attendance records from Supabase.',
    };
  }

  const rawRows = Array.isArray(data) ? (data as unknown as RawAttendanceRow[]) : [];
  const rows = rawRows
    .map(normalizeAttendanceRow)
    .filter(
      (row): row is AttendanceRecordRow =>
        row !== null && row.user_id === authCheck.userId
    );

  return { ok: true, data: rows };
}

export async function fetchTodayAllAttendance(
  todayIstDate: string
): Promise<AttendanceServiceResult<AttendanceRecordRow[]>> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  if (authCheck.role !== 'admin') {
    return {
      ok: false,
      error: 'Administrator privileges are required to view all attendance.',
    };
  }

  const { data, error } = await supabase
    .from('attendance')
    .select(ATTENDANCE_SELECT_COLUMNS)
    .eq('attendance_date', todayIstDate)
    .order('check_in_at', { ascending: true });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to load today attendance records.',
    };
  }

  const rawRows = Array.isArray(data) ? (data as unknown as RawAttendanceRow[]) : [];
  const rows = rawRows
    .map(normalizeAttendanceRow)
    .filter((row): row is AttendanceRecordRow => row !== null);

  return { ok: true, data: rows };
}

export async function performCheckIn(
  reason?: string
): Promise<
  AttendanceServiceResult<{
    attendance: AttendanceRecordRow;
    arrivalStatus: 'present' | 'late' | null;
  }>
> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Internet connection required to record verified attendance.',
    };
  }

  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  const body = reason && reason.trim() ? { reason: reason.trim() } : {};

  const { data, error } =
    await supabase.functions.invoke<CheckInFunctionResponse>('check-in', {
      body,
    });

  if (error) {
    const message = await extractFunctionErrorMessage(
      error,
      'Unable to complete check-in right now.'
    );
    return { ok: false, error: message };
  }

  if (!data || data.success !== true || !data.attendance) {
    const message =
      (typeof data?.error === 'string' && data.error.trim()) ||
      (typeof data?.message === 'string' && data.message.trim()) ||
      'Unable to record check-in.';
    return { ok: false, error: message };
  }

  const normalized = normalizeAttendanceRow(data.attendance);
  if (!normalized || normalized.user_id !== authCheck.userId) {
    return {
      ok: false,
      error: 'Received invalid attendance record from check-in service.',
    };
  }

  const arrivalStatus =
    data.arrival_status === 'late' || data.arrival_status === 'present'
      ? data.arrival_status
      : null;

  return {
    ok: true,
    data: {
      attendance: normalized,
      arrivalStatus,
    },
  };
}

export async function performCheckOut(
  reason?: string
): Promise<
  AttendanceServiceResult<AttendanceRecordRow>
> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Internet connection required to record verified attendance.',
    };
  }

  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  const body = reason && reason.trim() ? { reason: reason.trim() } : {};

  const { data, error } =
    await supabase.functions.invoke<CheckOutFunctionResponse>('check-out', {
      body,
    });

  if (error) {
    const message = await extractFunctionErrorMessage(
      error,
      'Unable to complete check-out right now.'
    );
    return { ok: false, error: message };
  }

  if (!data || data.success !== true || !data.attendance) {
    const message =
      (typeof data?.error === 'string' && data.error.trim()) ||
      (typeof data?.message === 'string' && data.message.trim()) ||
      'Unable to record check-out.';
    return { ok: false, error: message };
  }

  const normalized = normalizeAttendanceRow(data.attendance);
  if (!normalized || normalized.user_id !== authCheck.userId) {
    return {
      ok: false,
      error: 'Received invalid attendance record from check-out service.',
    };
  }

  return { ok: true, data: normalized };
}

export function mapDbStatusToUiStatus(status: AttendanceDbStatus): AttendanceStatus {
  if (status === 'present') return 'Present';
  if (status === 'late') return 'Late';
  if (status === 'half_day') return 'Half Day';
  if (status === 'leave') return 'Leave';
  return 'Incomplete';
}

export function calculateNetWorkingMinutesFromDates(
  checkInDate: Date,
  checkOutDate: Date
): number {
  const netSeconds = calculateLiveNetWorkingSeconds(checkInDate, checkOutDate);
  return Math.max(0, Math.floor(netSeconds / 60));
}

export function mapAttendanceRowToHistory(
  row: AttendanceRecordRow,
  employeeCode: string
): EmployeeHistoryRecord {
  const anchorDate = new Date(`${row.attendance_date}T12:00:00+05:30`);
  const validAnchor = !Number.isNaN(anchorDate.getTime());

  const dateLabel = validAnchor ? formatIstShortDate(anchorDate) : row.attendance_date;
  const dayLabel = validAnchor ? getIstDateParts(anchorDate).weekdayLong : '';

  const checkInDate = row.check_in_at ? new Date(row.check_in_at) : null;
  const validCheckIn =
    checkInDate && !Number.isNaN(checkInDate.getTime()) ? checkInDate : null;

  const checkOutDate = row.check_out_at ? new Date(row.check_out_at) : null;
  const validCheckOut =
    checkOutDate && !Number.isNaN(checkOutDate.getTime()) ? checkOutDate : null;

  const checkInStr = validCheckIn ? formatIstShortTime(validCheckIn) : null;
  const checkOutStr = validCheckOut ? formatIstShortTime(validCheckOut) : null;

  let workingHours = '00h 00m';
  if (validCheckIn && validCheckOut) {
    const netMins = calculateNetWorkingMinutesFromDates(validCheckIn, validCheckOut);
    workingHours = formatMinutesLabel(netMins);
  } else if (validCheckIn && !validCheckOut) {
    workingHours = 'Pending Check-Out';
  }

  const uiStatus = mapDbStatusToUiStatus(row.status);
  let notes = `${OFFICE_CONFIG.locationLabel}`;
  if (row.status === 'leave') {
    workingHours = '—';
    notes = `${OFFICE_CONFIG.locationLabel} · Approved Leave`;
  } else if (validCheckIn && validCheckOut) {
    notes = `${OFFICE_CONFIG.locationLabel} · Lunch 1 PM–2 PM excluded`;
  } else if (validCheckIn) {
    const arrival = classifyCheckInDate(validCheckIn);
    notes = `${OFFICE_CONFIG.locationLabel} · Check-in ${arrival} (Incomplete until check-out)`;
  }

  return {
    id: row.id,
    employeeId: employeeCode,
    attendanceDate: row.attendance_date,
    date: dateLabel,
    dayLabel,
    checkIn: checkInStr,
    checkOut: checkOutStr,
    workingHours,
    status: uiStatus,
    notes,
  };
}

export interface OfficeSettingsDbRow {
  id: boolean;
  office_name?: string | null;
  timezone?: string | null;
  opening_time?: string | null;
  closing_time?: string | null;
  lunch_start?: string | null;
  lunch_end?: string | null;
  late_after?: string | null;
  weekly_holiday?: string | number | null;
  daily_summary_time?: string | null;
  admin_email?: string | null;
  office_public_ip?: string | null;
  policy_effective_date?: string | null;
  earliest_check_in?: string | null;
  normal_check_in_deadline?: string | null;
  required_elapsed_hours?: number | null;
  lunch_duration_minutes?: number | null;
  net_working_hours_target?: number | null;
  half_day_policy?: 'deduct_half_day' | 'flag_only' | null;
  created_at?: string;
  updated_at?: string;
}

export function mapOfficeSettingsRowToSettings(
  row: OfficeSettingsDbRow | null | undefined,
  fallback: AttendanceSettings = DEFAULT_SETTINGS
): AttendanceSettings {
  if (!row) return fallback;

  const normalizeTime = (val: unknown, fb: string): string => {
    if (typeof val === 'string' && val.trim()) {
      return val.trim().slice(0, 5);
    }
    return fb;
  };

  return {
    officeName:
      typeof row.office_name === 'string' && row.office_name.trim()
        ? row.office_name.trim()
        : fallback.officeName,
    officeLocation: fallback.officeLocation,
    timezone:
      typeof row.timezone === 'string' && row.timezone.trim()
        ? row.timezone.trim()
        : fallback.timezone,
    officeOpen: normalizeTime(row.opening_time, fallback.officeOpen),
    officeClose: normalizeTime(row.closing_time, fallback.officeClose),
    lunchStart: normalizeTime(row.lunch_start, fallback.lunchStart),
    lunchEnd: normalizeTime(row.lunch_end, fallback.lunchEnd),
    lateCutoff: normalizeTime(row.late_after, fallback.lateCutoff),
    workingDays: fallback.workingDays,
    weeklyHoliday:
      typeof row.weekly_holiday === 'string' && row.weekly_holiday.trim()
        ? row.weekly_holiday.trim()
        : fallback.weeklyHoliday,
    dailySummaryTimeIst: normalizeTime(row.daily_summary_time, fallback.dailySummaryTimeIst),
    dailySummaryRecipient:
      typeof row.admin_email === 'string' && row.admin_email.trim()
        ? row.admin_email.trim()
        : fallback.dailySummaryRecipient,
    enableOfficeIpVerification: Boolean(row.office_public_ip && row.office_public_ip.trim()),
    allowedOfficeIp:
      typeof row.office_public_ip === 'string' ? row.office_public_ip.trim() : fallback.allowedOfficeIp,
    autoRemindMissedCheckOut: fallback.autoRemindMissedCheckOut,
    emailNotifications: fallback.emailNotifications,
    policyEffectiveDate:
      typeof row.policy_effective_date === 'string' && row.policy_effective_date.trim()
        ? row.policy_effective_date.slice(0, 10)
        : fallback.policyEffectiveDate,
    earliestCheckIn: normalizeTime(row.earliest_check_in, fallback.earliestCheckIn),
    normalCheckInDeadline: normalizeTime(row.normal_check_in_deadline, fallback.normalCheckInDeadline),
    requiredElapsedHours:
      typeof row.required_elapsed_hours === 'number'
        ? row.required_elapsed_hours
        : Number(row.required_elapsed_hours) || fallback.requiredElapsedHours,
    lunchDurationMinutes:
      typeof row.lunch_duration_minutes === 'number'
        ? row.lunch_duration_minutes
        : Number(row.lunch_duration_minutes) || fallback.lunchDurationMinutes,
    netWorkingHoursTarget:
      typeof row.net_working_hours_target === 'number'
        ? row.net_working_hours_target
        : Number(row.net_working_hours_target) || fallback.netWorkingHoursTarget,
    halfDayPolicy:
      row.half_day_policy === 'flag_only' ? 'flag_only' : 'deduct_half_day',
  };
}

export async function fetchOfficeSettings(): Promise<
  AttendanceServiceResult<AttendanceSettings>
> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  const { data, error } = await supabase
    .from('office_settings')
    .select('*')
    .limit(1)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to load office settings from Supabase.',
    };
  }

  const settings = mapOfficeSettingsRowToSettings(data as OfficeSettingsDbRow);
  return { ok: true, data: settings };
}

export async function updateOfficeSettings(
  settings: AttendanceSettings
): Promise<AttendanceServiceResult<AttendanceSettings>> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }
  if (authCheck.role !== 'admin') {
    return {
      ok: false,
      error: 'Administrator privileges are required to update office settings.',
    };
  }

  const payload: Partial<OfficeSettingsDbRow> = {
    office_name: settings.officeName.trim(),
    opening_time: `${settings.officeOpen}:00`,
    closing_time: `${settings.officeClose}:00`,
    lunch_start: `${settings.lunchStart}:00`,
    lunch_end: `${settings.lunchEnd}:00`,
    late_after: `${settings.lateCutoff}:00`,
    daily_summary_time: `${settings.dailySummaryTimeIst}:00`,
    admin_email: settings.dailySummaryRecipient.trim(),
    office_public_ip: settings.allowedOfficeIp.trim() || null,
    policy_effective_date: settings.policyEffectiveDate,
    earliest_check_in: `${settings.earliestCheckIn}:00`,
    normal_check_in_deadline: `${settings.normalCheckInDeadline}:00`,
    required_elapsed_hours: Number(settings.requiredElapsedHours) || 7.0,
    lunch_duration_minutes: Number(settings.lunchDurationMinutes) || 60,
    net_working_hours_target: Number(settings.netWorkingHoursTarget) || 6.0,
    half_day_policy: settings.halfDayPolicy,
  };

  const { error } = await supabase
    .from('office_settings')
    .update(payload)
    .eq('id', true);

  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to save office settings to Supabase.',
    };
  }

  return { ok: true, data: settings };
}

export interface SubmitRegularizationPayload {
  attendance_id: string;
  regularization_type: RegularizationType;
  reason: string;
  proposed_checkout_at?: string | null;
}

export async function submitRegularization(
  payload: SubmitRegularizationPayload
): Promise<AttendanceServiceResult<RegularizationRequest>> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Internet connection required to submit regularization request.',
    };
  }

  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  const { data, error } = await supabase.functions.invoke<{
    success?: boolean;
    regularization?: RegularizationRequest;
    error?: string;
    message?: string;
  }>('submit-regularization', {
    body: {
      attendance_id: payload.attendance_id,
      regularization_type: payload.regularization_type,
      reason: payload.reason.trim(),
      proposed_checkout_at: payload.proposed_checkout_at || undefined,
    },
  });

  if (error) {
    const message = await extractFunctionErrorMessage(
      error,
      'Unable to submit regularization request.'
    );
    return { ok: false, error: message };
  }

  if (!data || data.success !== true || !data.regularization) {
    const message =
      (typeof data?.error === 'string' && data.error.trim()) ||
      (typeof data?.message === 'string' && data.message.trim()) ||
      'Unable to submit regularization request.';
    return { ok: false, error: message };
  }

  return { ok: true, data: data.regularization };
}

export interface ReviewRegularizationPayload {
  regularization_id: string;
  decision: 'approved' | 'rejected';
  review_note?: string;
}

export async function reviewRegularization(
  payload: ReviewRegularizationPayload
): Promise<
  AttendanceServiceResult<{
    regularization: RegularizationRequest;
    attendance?: AttendanceRecordRow;
  }>
> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Internet connection required to review regularization request.',
    };
  }

  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }
  if (authCheck.role !== 'admin') {
    return {
      ok: false,
      error: 'Administrator privileges are required to review regularizations.',
    };
  }

  const { data, error } = await supabase.functions.invoke<{
    success?: boolean;
    regularization?: RegularizationRequest;
    attendance?: RawAttendanceRow;
    error?: string;
    message?: string;
  }>('review-regularization', {
    body: {
      regularization_id: payload.regularization_id,
      decision: payload.decision,
      review_note: payload.review_note?.trim() || undefined,
    },
  });

  if (error) {
    const message = await extractFunctionErrorMessage(
      error,
      'Unable to review regularization request.'
    );
    return { ok: false, error: message };
  }

  if (!data || data.success !== true || !data.regularization) {
    const message =
      (typeof data?.error === 'string' && data.error.trim()) ||
      (typeof data?.message === 'string' && data.message.trim()) ||
      'Unable to review regularization request.';
    return { ok: false, error: message };
  }

  const normalizedAttendance = data.attendance
    ? normalizeAttendanceRow(data.attendance) ?? undefined
    : undefined;

  return {
    ok: true,
    data: {
      regularization: data.regularization,
      attendance: normalizedAttendance,
    },
  };
}

export async function fetchEmployeeRegularizations(
  userId?: string
): Promise<AttendanceServiceResult<RegularizationRequest[]>> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  const targetUserId = userId || authCheck.userId;
  if (authCheck.role !== 'admin' && targetUserId !== authCheck.userId) {
    return {
      ok: false,
      error: 'Access denied: You cannot view other employees’ regularizations.',
    };
  }

  const { data, error } = await supabase
    .from('attendance_regularizations')
    .select(`
      id, attendance_id, user_id, regularization_type, reason, proposed_checkout_at,
      status, reviewed_by, reviewed_at, review_note, created_at, updated_at
    `)
    .eq('user_id', targetUserId)
    .order('created_at', { ascending: false });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to fetch regularization requests.',
    };
  }

  const rows = (data as unknown as RegularizationRequest[]) || [];
  return { ok: true, data: rows };
}

export async function fetchAllRegularizations(): Promise<
  AttendanceServiceResult<RegularizationRequest[]>
> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }
  if (authCheck.role !== 'admin') {
    return {
      ok: false,
      error: 'Administrator privileges are required to view all regularizations.',
    };
  }

  // Fetch regularizations and profiles
  const [regResult, profilesResult] = await Promise.all([
    supabase
      .from('attendance_regularizations')
      .select(`
        id, attendance_id, user_id, regularization_type, reason, proposed_checkout_at,
        status, reviewed_by, reviewed_at, review_note, created_at, updated_at
      `)
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('id, employee_code, full_name, email'),
  ]);

  if (regResult.error) {
    return {
      ok: false,
      error: regResult.error.message || 'Unable to load regularization requests.',
    };
  }

  const profileMap = new Map<string, { employee_code: string; full_name: string }>();
  if (Array.isArray(profilesResult.data)) {
    for (const p of profilesResult.data) {
      if (p.id) {
        profileMap.set(p.id, {
          employee_code: p.employee_code || '',
          full_name: p.full_name || '',
        });
      }
    }
  }

  const rawList = (regResult.data as unknown as RegularizationRequest[]) || [];
  const list = rawList.map((req) => {
    const prof = profileMap.get(req.user_id);
    const reviewer = req.reviewed_by ? profileMap.get(req.reviewed_by) : undefined;
    return {
      ...req,
      employee_name: prof?.full_name || 'Employee',
      employee_code: prof?.employee_code || '',
      reviewer_name: reviewer?.full_name,
    };
  });

  return { ok: true, data: list };
}

export async function fetchAttendanceHistoryRange(
  startDate: string,
  endDate: string
): Promise<AttendanceServiceResult<AttendanceRecordRow[]>> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  let query = supabase
    .from('attendance')
    .select(ATTENDANCE_SELECT_COLUMNS)
    .gte('attendance_date', startDate)
    .lte('attendance_date', endDate)
    .order('attendance_date', { ascending: false });

  if (authCheck.role !== 'admin') {
    query = query.eq('user_id', authCheck.userId);
  }

  const { data, error } = await query;
  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to load attendance records for range.',
    };
  }

  const rawRows = Array.isArray(data) ? (data as unknown as RawAttendanceRow[]) : [];
  const rows = rawRows
    .map(normalizeAttendanceRow)
    .filter((r): r is AttendanceRecordRow => r !== null);

  return { ok: true, data: rows };
}

const AVATAR_COLORS = [
  'bg-violet-600',
  'bg-emerald-600',
  'bg-sky-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-indigo-600',
];

function getAvatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
    hash |= 0;
  }
  const idx = Math.abs(hash) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx] || 'bg-violet-600';
}

function mapDbLeaveStatusToUi(status: string): LeaveStatus {
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'cancelled') return 'Cancelled';
  return 'Pending';
}

export async function fetchCompanyHolidays(): Promise<
  AttendanceServiceResult<CompanyHoliday[]>
> {
  const { data, error } = await supabase
    .from('holidays')
    .select('id, holiday_date, holiday_name')
    .order('holiday_date', { ascending: true });

  if (error) {
    return { ok: false, error: error.message || 'Unable to fetch company holidays.' };
  }

  const holidays = (data as unknown as CompanyHoliday[]) || [];
  return { ok: true, data: holidays };
}

export async function fetchOwnLeaveRequests(
  userId: string
): Promise<AttendanceServiceResult<LeaveRequest[]>> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  const targetUserId = authCheck.role === 'admin' ? userId : authCheck.userId;

  const { data, error } = await supabase
    .from('leave_requests')
    .select(`
      id, user_id, start_date, end_date, reason, status,
      reviewed_by, reviewed_at, admin_comment, created_at,
      leave_type, working_days, document_url
    `)
    .eq('user_id', targetUserId)
    .order('created_at', { ascending: false });

  if (error) {
    return { ok: false, error: error.message || 'Unable to load leave requests.' };
  }

  interface RawLeaveRow {
    id: string;
    user_id: string;
    start_date: string;
    end_date: string;
    reason: string;
    status: string;
    reviewed_by?: string | null;
    reviewed_at?: string | null;
    admin_comment?: string | null;
    created_at: string;
    leave_type?: string | null;
    working_days?: number | string | null;
    document_url?: string | null;
  }

  const rawRows = (Array.isArray(data) ? data : []) as unknown as RawLeaveRow[];
  const list: LeaveRequest[] = rawRows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    employeeId: '',
    employeeName: '',
    department: 'Engineering',
    leaveType: (r.leave_type as LeaveType) || 'Unspecified',
    startDate: r.start_date,
    endDate: r.end_date,
    days: Number(r.working_days) || 1,
    reason: r.reason,
    status: mapDbLeaveStatusToUi(r.status),
    submittedAt: r.created_at,
    reviewedBy: r.reviewed_by,
    reviewedAt: r.reviewed_at,
    adminComment: r.admin_comment,
    documentUrl: r.document_url,
    avatarColor: getAvatarColor(r.user_id),
  }));

  return { ok: true, data: list };
}

export async function fetchAllLeaveRequests(): Promise<
  AttendanceServiceResult<LeaveRequest[]>
> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }
  if (authCheck.role !== 'admin') {
    return {
      ok: false,
      error: 'Administrator privileges are required to view all leave requests.',
    };
  }

  const [leaveResult, profilesResult] = await Promise.all([
    supabase
      .from('leave_requests')
      .select(`
        id, user_id, start_date, end_date, reason, status,
        reviewed_by, reviewed_at, admin_comment, created_at,
        leave_type, working_days, document_url
      `)
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('id, employee_code, full_name, department'),
  ]);

  if (leaveResult.error) {
    return {
      ok: false,
      error: leaveResult.error.message || 'Unable to load leave requests.',
    };
  }

  const profileMap = new Map<
    string,
    { employee_code: string; full_name: string; department: Department }
  >();
  if (Array.isArray(profilesResult.data)) {
    for (const p of profilesResult.data) {
      if (p.id) {
        profileMap.set(p.id, {
          employee_code: p.employee_code || '',
          full_name: p.full_name || '',
          department: (p.department as Department) || 'Engineering',
        });
      }
    }
  }

  interface RawLeaveRow {
    id: string;
    user_id: string;
    start_date: string;
    end_date: string;
    reason: string;
    status: string;
    reviewed_by?: string | null;
    reviewed_at?: string | null;
    admin_comment?: string | null;
    created_at: string;
    leave_type?: string | null;
    working_days?: number | string | null;
    document_url?: string | null;
  }

  const rawRows = (Array.isArray(leaveResult.data) ? leaveResult.data : []) as unknown as RawLeaveRow[];
  const list: LeaveRequest[] = rawRows.map((r) => {
    const prof = profileMap.get(r.user_id);
    return {
      id: r.id,
      userId: r.user_id,
      employeeId: prof?.employee_code || '',
      employeeName: prof?.full_name || 'Employee',
      department: prof?.department || 'Engineering',
      leaveType: (r.leave_type as LeaveType) || 'Unspecified',
      startDate: r.start_date,
      endDate: r.end_date,
      days: Number(r.working_days) || 1,
      reason: r.reason,
      status: mapDbLeaveStatusToUi(r.status),
      submittedAt: r.created_at,
      reviewedBy: r.reviewed_by,
      reviewedAt: r.reviewed_at,
      adminComment: r.admin_comment,
      documentUrl: r.document_url,
      avatarColor: getAvatarColor(r.user_id),
    };
  });

  return { ok: true, data: list };
}

export async function submitLeaveRequest(
  payload: SubmitLeavePayload
): Promise<AttendanceServiceResult<LeaveRequest>> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Internet connection required to submit leave request.',
    };
  }

  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  if (!payload.start_date || !payload.end_date) {
    return { ok: false, error: 'Start date and end date are required.' };
  }

  if (payload.end_date < payload.start_date) {
    return { ok: false, error: 'End date cannot be earlier than start date.' };
  }

  const trimmedReason = payload.reason.trim();
  if (trimmedReason.length < 4) {
    return {
      ok: false,
      error: 'Please provide a reason of at least 4 characters.',
    };
  }

  const workingDays = Number(payload.working_days);
  if (Number.isNaN(workingDays) || workingDays <= 0) {
    return {
      ok: false,
      error: 'Selected date range contains 0 working days.',
    };
  }

  const { data, error } = await supabase
    .from('leave_requests')
    .insert({
      user_id: authCheck.userId,
      leave_type: payload.leave_type,
      start_date: payload.start_date,
      end_date: payload.end_date,
      reason: trimmedReason,
      working_days: workingDays,
      document_url: payload.document_url || null,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) {
    if (
      error.code === '23P01' ||
      error.message.toLowerCase().includes('overlapping') ||
      error.message.toLowerCase().includes('no_overlapping_active_leaves')
    ) {
      return {
        ok: false,
        error:
          'You already have an active (pending or approved) leave request overlapping with these dates.',
      };
    }
    return {
      ok: false,
      error: error.message || 'Unable to submit leave request.',
    };
  }

  const row = data as {
    id: string;
    user_id: string;
    start_date: string;
    end_date: string;
    reason: string;
    status: string;
    leave_type?: string | null;
    working_days?: number | string | null;
    created_at: string;
  };

  const formatted: LeaveRequest = {
    id: row.id,
    userId: row.user_id,
    employeeId: '',
    employeeName: '',
    department: 'Engineering',
    leaveType: (row.leave_type as LeaveType) || payload.leave_type,
    startDate: row.start_date,
    endDate: row.end_date,
    days: Number(row.working_days) || workingDays,
    reason: row.reason,
    status: 'Pending',
    submittedAt: row.created_at,
    avatarColor: getAvatarColor(row.user_id),
  };

  return { ok: true, data: formatted };
}

export async function cancelLeaveRequest(
  requestId: string
): Promise<AttendanceServiceResult<void>> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }

  const { error } = await supabase.rpc('cancel_leave_request', {
    p_request_id: requestId,
    p_user_id: authCheck.userId,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to cancel leave request.',
    };
  }

  return { ok: true, data: undefined };
}

export async function reviewLeaveRequest(payload: {
  requestId: string;
  decision: 'approved' | 'rejected';
  adminComment?: string;
}): Promise<AttendanceServiceResult<void>> {
  const authCheck = await verifyActiveAuthenticatedUser();
  if (!authCheck.ok) {
    return { ok: false, error: authCheck.error };
  }
  if (authCheck.role !== 'admin') {
    return {
      ok: false,
      error: 'Administrator privileges are required to review leave requests.',
    };
  }

  if (
    payload.decision === 'rejected' &&
    (!payload.adminComment || payload.adminComment.trim().length < 4)
  ) {
    return {
      ok: false,
      error: 'A mandatory rejection reason of at least 4 characters is required.',
    };
  }

  const { error } = await supabase.rpc('review_leave_request', {
    p_request_id: payload.requestId,
    p_decision: payload.decision,
    p_admin_comment: payload.adminComment ? payload.adminComment.trim() : null,
    p_reviewer_id: authCheck.userId,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Database leave review operation failed.',
    };
  }

  return { ok: true, data: undefined };
}

