import type { Session } from '@supabase/supabase-js';
import type { UserRole } from '../types/attendance';
import { supabase } from './supabase';

const RECOVERY_SESSION_STORAGE_KEY = 'mentorlive_password_recovery';
const PROFILE_SELECT_WITH_JOINED_DATE =
  'id, employee_code, full_name, email, role, department, job_title, is_active, joined_date';
const PROFILE_SELECT_BASE =
  'id, employee_code, full_name, email, role, department, job_title, is_active';

let joinedDateColumnSupported = true;

export interface DirectoryProfile {
  id: string;
  employee_code: string;
  full_name: string;
  email: string;
  role: UserRole;
  department: string;
  job_title: string;
  is_active: boolean;
  joined_date: string | null;
}

export interface CreateEmployeePayload {
  employee_code: string;
  full_name: string;
  email: string;
  password: string;
  department: string;
  job_title: string;
  joined_date: string;
}

export interface UpdateEmployeePayload {
  employee_code: string;
  full_name: string;
  department: string;
  job_title: string;
  joined_date?: string | null;
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

interface RawProfileRow {
  id: unknown;
  employee_code: unknown;
  full_name: unknown;
  email: unknown;
  role: unknown;
  department: unknown;
  job_title: unknown;
  is_active: unknown;
  joined_date?: unknown;
}

interface CreateEmployeeFunctionResponse {
  success?: boolean;
  error?: string;
  message?: string;
  user?: unknown;
  profile?: unknown;
}

interface PostgrestErrorLike {
  code?: string;
  message?: string;
  details?: string;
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

function isMissingJoinedDateColumnError(error: PostgrestErrorLike | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message ?? '').toLowerCase();
  const details = (error.details ?? '').toLowerCase();
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    ((msg.includes('joined_date') || details.includes('joined_date')) &&
      (msg.includes('does not exist') || msg.includes('could not find')))
  );
}

function formatDatabaseError(
  error: PostgrestErrorLike | null | undefined,
  fallback: string
): string {
  if (!error) return fallback;
  const msg = error.message ?? '';
  const lower = msg.toLowerCase();

  if (error.code === '23505') {
    if (lower.includes('employee_code')) {
      return 'An employee with this Employee Code already exists.';
    }
    if (lower.includes('email')) {
      return 'An employee with this Email already exists.';
    }
    return 'A duplicate employee record already exists.';
  }

  if (error.code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Permission denied by database security policy. Ensure you are signed in as an active administrator.';
  }

  return msg.trim() || fallback;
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
        // Ignore non-JSON error responses
      }
    }
    const maybeMessage = (error as { message?: unknown }).message;
    if (typeof maybeMessage === 'string' && maybeMessage.trim()) {
      return maybeMessage;
    }
  }
  return fallbackMessage;
}

function normalizeProfileRow(raw: RawProfileRow): DirectoryProfile | null {
  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    return null;
  }

  const role: UserRole = raw.role === 'admin' ? 'admin' : 'employee';
  const joinedRaw =
    typeof raw.joined_date === 'string' && raw.joined_date.trim()
      ? raw.joined_date.trim().slice(0, 10)
      : null;

  return {
    id: raw.id,
    employee_code:
      typeof raw.employee_code === 'string' && raw.employee_code.trim()
        ? raw.employee_code.trim().toUpperCase()
        : 'UNASSIGNED',
    full_name:
      typeof raw.full_name === 'string' && raw.full_name.trim()
        ? raw.full_name.trim()
        : 'Unnamed User',
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    role,
    department:
      typeof raw.department === 'string' && raw.department.trim()
        ? raw.department.trim()
        : 'Unassigned',
    job_title:
      typeof raw.job_title === 'string' && raw.job_title.trim()
        ? raw.job_title.trim()
        : 'Team Member',
    is_active: raw.is_active === true,
    joined_date: joinedRaw,
  };
}

export async function verifyActiveAdmin(): Promise<
  { ok: true; adminId: string } | { ok: false; error: string }
> {
  if (hasRecoveryStorageFlag()) {
    return {
      ok: false,
      error: 'Complete or cancel password recovery before managing employees.',
    };
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session) {
    return {
      ok: false,
      error: 'Authentication required. Please sign in as an active administrator.',
    };
  }

  if (isRecoveryJwtSession(sessionData.session)) {
    return {
      ok: false,
      error: 'Password recovery sessions cannot perform employee management operations.',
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
      error: profileError?.message || 'Unable to verify administrator permissions.',
    };
  }

  const raw = profileData as { id?: unknown; role?: unknown; is_active?: unknown };
  if (raw.id !== authUser.id) {
    return { ok: false, error: 'Profile verification mismatch. Access denied.' };
  }
  if (raw.is_active !== true) {
    return {
      ok: false,
      error: 'Your administrator account is inactive. Operation denied.',
    };
  }
  if (raw.role !== 'admin') {
    return {
      ok: false,
      error: 'Administrator privileges are required to manage employees.',
    };
  }

  return { ok: true, adminId: authUser.id };
}

export async function fetchDirectoryProfiles(): Promise<ServiceResult<DirectoryProfile[]>> {
  const adminCheck = await verifyActiveAdmin();
  if (!adminCheck.ok) {
    return { ok: false, error: adminCheck.error };
  }

  const runSelect = async (columns: string) =>
    supabase
      .from('profiles')
      .select(columns)
      .order('employee_code', { ascending: true });

  const initialColumns = joinedDateColumnSupported
    ? PROFILE_SELECT_WITH_JOINED_DATE
    : PROFILE_SELECT_BASE;

  let { data, error } = await runSelect(initialColumns);

  if (error && joinedDateColumnSupported && isMissingJoinedDateColumnError(error)) {
    joinedDateColumnSupported = false;
    ({ data, error } = await runSelect(PROFILE_SELECT_BASE));
  }

  if (error) {
    return {
      ok: false,
      error: formatDatabaseError(
        error,
        'Unable to load employee profiles from Supabase.'
      ),
    };
  }

  const rows = Array.isArray(data) ? (data as unknown as RawProfileRow[]) : [];
  const normalized = rows
    .map(normalizeProfileRow)
    .filter((item): item is DirectoryProfile => item !== null);

  return { ok: true, data: normalized };
}

export async function createEmployeeAccount(
  input: CreateEmployeePayload
): Promise<ServiceResult<{ employeeCode: string; fullName: string }>> {
  const adminCheck = await verifyActiveAdmin();
  if (!adminCheck.ok) {
    return { ok: false, error: adminCheck.error };
  }

  const employeeCode = input.employee_code.trim().toUpperCase();
  const fullName = input.full_name.trim();
  const email = input.email.trim().toLowerCase();
  const department = input.department.trim();
  const jobTitle = input.job_title.trim();
  const joinedDate = input.joined_date.trim();

  if (!employeeCode) {
    return { ok: false, error: 'Employee code is required.' };
  }
  if (!fullName) {
    return { ok: false, error: 'Full name is required.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Please enter a valid work email address.' };
  }
  if (input.password.length < 8 || !input.password.trim()) {
    return {
      ok: false,
      error: 'Password must be at least 8 non-whitespace characters.',
    };
  }
  if (!department) {
    return { ok: false, error: 'Department is required.' };
  }
  if (!jobTitle) {
    return { ok: false, error: 'Job title is required.' };
  }

  const { data, error } =
    await supabase.functions.invoke<CreateEmployeeFunctionResponse>('create-employee', {
      body: {
        employee_code: employeeCode,
        full_name: fullName,
        email,
        password: input.password,
        department,
        job_title: jobTitle,
        joined_date: joinedDate,
      },
    });

  if (error) {
    const message = await extractFunctionErrorMessage(
      error,
      'Unable to create employee account right now.'
    );
    return { ok: false, error: message };
  }

  if (data && (data.success === false || (typeof data.error === 'string' && data.error.trim()))) {
    return {
      ok: false,
      error:
        (typeof data.error === 'string' && data.error.trim()) ||
        (typeof data.message === 'string' && data.message.trim()) ||
        'Unable to create employee account.',
    };
  }

  return {
    ok: true,
    data: {
      employeeCode,
      fullName,
    },
  };
}

export async function updateEmployeeProfile(
  profileId: string,
  input: UpdateEmployeePayload
): Promise<ServiceResult<DirectoryProfile>> {
  const adminCheck = await verifyActiveAdmin();
  if (!adminCheck.ok) {
    return { ok: false, error: adminCheck.error };
  }

  const employeeCode = input.employee_code.trim().toUpperCase();
  const fullName = input.full_name.trim();
  const department = input.department.trim();
  const jobTitle = input.job_title.trim();
  const joinedDate = input.joined_date?.trim() ?? '';

  if (!employeeCode) {
    return { ok: false, error: 'Employee code is required.' };
  }
  if (!fullName) {
    return { ok: false, error: 'Full name is required.' };
  }
  if (!department) {
    return { ok: false, error: 'Department is required.' };
  }
  if (!jobTitle) {
    return { ok: false, error: 'Job title is required.' };
  }

  const runUpdate = async (includeJoinedDate: boolean) => {
    const payload: Record<string, string> = {
      employee_code: employeeCode,
      full_name: fullName,
      department,
      job_title: jobTitle,
    };
    if (includeJoinedDate && joinedDate) {
      payload.joined_date = joinedDate;
    }

    const selectCols = includeJoinedDate
      ? PROFILE_SELECT_WITH_JOINED_DATE
      : PROFILE_SELECT_BASE;

    return supabase
      .from('profiles')
      .update(payload)
      .eq('id', profileId)
      .select(selectCols)
      .maybeSingle();
  };

  let { data, error } = await runUpdate(joinedDateColumnSupported);

  if (error && joinedDateColumnSupported && isMissingJoinedDateColumnError(error)) {
    joinedDateColumnSupported = false;
    ({ data, error } = await runUpdate(false));
  }

  if (error) {
    return {
      ok: false,
      error: formatDatabaseError(error, 'Unable to update employee profile.'),
    };
  }

  if (!data) {
    return {
      ok: false,
      error: 'Employee profile update was denied or the record was not found.',
    };
  }

  const normalized = normalizeProfileRow(data as unknown as RawProfileRow);
  if (!normalized) {
    return { ok: false, error: 'Received malformed profile data from database.' };
  }

  return { ok: true, data: normalized };
}

export async function updateEmployeeActiveStatus(
  profileId: string,
  nextIsActive: boolean
): Promise<ServiceResult<DirectoryProfile>> {
  const adminCheck = await verifyActiveAdmin();
  if (!adminCheck.ok) {
    return { ok: false, error: adminCheck.error };
  }

  if (profileId === adminCheck.adminId && !nextIsActive) {
    return {
      ok: false,
      error: 'You cannot deactivate your own active administrator account.',
    };
  }

  const runStatusUpdate = async (selectCols: string) =>
    supabase
      .from('profiles')
      .update({ is_active: nextIsActive })
      .eq('id', profileId)
      .select(selectCols)
      .maybeSingle();

  const initialCols = joinedDateColumnSupported
    ? PROFILE_SELECT_WITH_JOINED_DATE
    : PROFILE_SELECT_BASE;

  let { data, error } = await runStatusUpdate(initialCols);

  if (error && joinedDateColumnSupported && isMissingJoinedDateColumnError(error)) {
    joinedDateColumnSupported = false;
    ({ data, error } = await runStatusUpdate(PROFILE_SELECT_BASE));
  }

  if (error) {
    return {
      ok: false,
      error: formatDatabaseError(error, 'Unable to update employee status.'),
    };
  }

  if (!data) {
    return {
      ok: false,
      error: 'Status update was denied or the employee profile was not found.',
    };
  }

  const normalized = normalizeProfileRow(data as unknown as RawProfileRow);
  if (!normalized) {
    return { ok: false, error: 'Received malformed profile data from database.' };
  }

  return { ok: true, data: normalized };
}

