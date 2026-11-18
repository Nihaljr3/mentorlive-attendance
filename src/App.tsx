import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AuthError, Session } from '@supabase/supabase-js';
import type {
  AdminSection,
  AttendanceAuditEntry,
  AttendanceRecordRow,
  AttendanceSettings,
  CompanyHoliday,
  Department,
  Employee,
  EmployeeHistoryRecord,
  LeaveRequest,
  LeaveStatus,
  RegularizationRequest,
  RegularizationType,
  SubmitLeavePayload,
  ToastItem,
  TodayAttendanceRecord,
  UserRole,
} from './types/attendance';
import {
  DEFAULT_SETTINGS,
  createInitialAuditHistory,
} from './data/mockData';
import {
  createEmployeeAccount,
  fetchDirectoryProfiles,
  updateEmployeeActiveStatus,
  updateEmployeeProfile,
  type CreateEmployeePayload,
  type DirectoryProfile,
  type ServiceResult,
  type UpdateEmployeePayload,
} from './utils/employeeService';
import {
  calculateNetWorkingMinutesFromDates,
  cancelLeaveRequest,
  fetchAllLeaveRequests,
  fetchAllRegularizations,
  fetchCompanyHolidays,
  fetchEmployeeRegularizations,
  fetchOfficeSettings,
  fetchOwnAttendanceRecords,
  fetchOwnLeaveRequests,
  fetchTodayAllAttendance,
  mapAttendanceRowToHistory,
  mapDbStatusToUiStatus,
  performCheckIn,
  performCheckOut,
  reviewLeaveRequest,
  reviewRegularization,
  submitLeaveRequest,
  submitRegularization,
  updateOfficeSettings,
} from './utils/attendanceService';
import {
  formatIstIsoDate,
  formatIstShortDate,
  formatIstShortTime,
  formatMinutesLabel,
  isSundayInIst,
} from './utils/attendanceUtils';
import { supabase } from './utils/supabase';
import { LoginPage, type LoginVerificationResult } from './pages/LoginPage';
import {
  EmployeeDashboard,
  type AttendanceActionFeedback,
} from './pages/EmployeeDashboard';
import {
  AdminDashboard,
  type ManualCorrectionPayload,
} from './pages/AdminDashboard';
import { EmployeeManagementPage } from './pages/EmployeeManagementPage';
import { AttendanceReportsPage } from './pages/AttendanceReportsPage';
import { LeaveManagementPage } from './pages/LeaveManagementPage';
import { SettingsPage } from './pages/SettingsPage';
import { EmployeeLayout } from './components/layout/EmployeeLayout';
import { AdminLayout } from './components/layout/AdminLayout';
import { ToastContainer } from './components/ui/ToastContainer';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { useNetworkStatus } from './hooks/useNetworkStatus';

interface AuthCallbackSnapshot {
  error: string | null;
  errorCode: string | null;
  errorDescription: string | null;
  callbackType: string | null;
  hadRecoveryType: boolean;
  hadCode: boolean;
  hadAccessToken: boolean;
}

interface VerifiedProfile {
  id: string;
  employee_code: string;
  full_name: string;
  email: string;
  role: UserRole;
  department: string;
  job_title: string;
  is_active: boolean;
}

interface RawProfileRow {
  id: unknown;
  employee_code: unknown;
  full_name: unknown;
  email: unknown;
  role: unknown;
  department: unknown;
  job_title: unknown;
  is_active: unknown;
}

const VALID_DEPARTMENTS: readonly Department[] = [
  'Engineering',
  'Product Design',
  'People Operations',
  'Sales & Growth',
  'Finance',
  'Customer Success',
];

const DIRECTORY_AVATAR_COLORS = [
  'bg-violet-600',
  'bg-navy-800',
  'bg-indigo-600',
  'bg-purple-600',
  'bg-navy-700',
  'bg-violet-700',
];

const AUTH_CALLBACK_PARAM_KEYS = [
  'access_token',
  'refresh_token',
  'expires_in',
  'expires_at',
  'token_type',
  'type',
  'provider_token',
  'provider_refresh_token',
  'error',
  'error_code',
  'error_description',
  'code',
  'token_hash',
] as const;

const RECOVERY_SESSION_STORAGE_KEY = 'mentorlive_password_recovery';

function setRecoveryStorageFlag(): void {
  try {
    window.sessionStorage.setItem(RECOVERY_SESSION_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

function hasRecoveryStorageFlag(): boolean {
  try {
    return window.sessionStorage.getItem(RECOVERY_SESSION_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function clearRecoveryStorageFlag(): void {
  try {
    window.sessionStorage.removeItem(RECOVERY_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted environments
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

const PROFILE_STORAGE_KEY = 'mentorlive_verified_profile';

function getCachedVerifiedProfile(): VerifiedProfile | null {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VerifiedProfile;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      typeof parsed.email === 'string' &&
      typeof parsed.employee_code === 'string' &&
      typeof parsed.full_name === 'string' &&
      parsed.is_active === true &&
      (parsed.role === 'admin' || parsed.role === 'employee')
    ) {
      return parsed;
    }
    // Invalid, inactive, or malformed cache: purge immediately
    clearCachedVerifiedProfile();
    return null;
  } catch {
    clearCachedVerifiedProfile();
    return null;
  }
}

function setCachedVerifiedProfile(profile: VerifiedProfile): void {
  try {
    const clean: VerifiedProfile = {
      id: profile.id,
      employee_code: profile.employee_code,
      full_name: profile.full_name,
      email: profile.email,
      role: profile.role,
      department: profile.department,
      job_title: profile.job_title,
      is_active: profile.is_active === true,
    };
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota/access errors in restricted environments
  }
}

function clearCachedVerifiedProfile(): void {
  try {
    window.localStorage.removeItem(PROFILE_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (!error) return false;
  if (typeof error === 'object' && error !== null) {
    const err = error as {
      name?: string;
      message?: string;
      status?: number;
      code?: string;
    };
    if (err.name === 'AuthRetryableFetchError') return true;
    if (typeof err.status === 'number' && (err.status === 0 || err.status >= 500)) {
      return true;
    }
    const msg = typeof err.message === 'string' ? err.message.toLowerCase() : '';
    if (
      msg.includes('failed to fetch') ||
      msg.includes('network') ||
      msg.includes('networkerror') ||
      msg.includes('load failed') ||
      msg.includes('fetch failed') ||
      msg.includes('abort')
    ) {
      return true;
    }
  }
  return false;
}

function isInvalidSessionError(error: AuthError | null | undefined): boolean {
  if (!error) return false;
  if (isNetworkError(error)) return false;
  const lowerMsg = error.message.toLowerCase();
  const code = error.code?.toLowerCase() ?? '';
  return (
    error.name === 'AuthSessionMissingError' ||
    error.name === 'AuthInvalidJwtError' ||
    error.status === 401 ||
    error.status === 403 ||
    code === 'session_expired' ||
    code === 'session_not_found' ||
    code === 'bad_jwt' ||
    code === 'invalid_jwt' ||
    code === 'user_not_found' ||
    code === 'otp_expired' ||
    lowerMsg.includes('auth session missing') ||
    lowerMsg.includes('jwt expired') ||
    lowerMsg.includes('invalid jwt') ||
    lowerMsg.includes('session expired') ||
    lowerMsg.includes('session from session_id claim in jwt does not exist')
  );
}

async function signOutSafely(): Promise<void> {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      await supabase.auth.signOut({ scope: 'local' });
    }
  } catch {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Ignore storage cleanup errors on fallback local sign-out
    }
  }
}

let preMountPasswordRecovery = false;
const preMountAuthSubscription = supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) {
    preMountPasswordRecovery = true;
    setRecoveryStorageFlag();
  } else if (event === 'SIGNED_OUT') {
    preMountPasswordRecovery = false;
    clearRecoveryStorageFlag();
  }
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    preMountAuthSubscription.data.subscription.unsubscribe();
  });
}

function readAuthCallbackSnapshot(): AuthCallbackSnapshot {
  const searchParams = new URLSearchParams(window.location.search);
  const rawHash = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(rawHash);

  const error = hashParams.get('error') ?? searchParams.get('error');
  const errorCode =
    hashParams.get('error_code') ?? searchParams.get('error_code');
  const errorDescription =
    hashParams.get('error_description') ?? searchParams.get('error_description');
  const callbackType = hashParams.get('type') ?? searchParams.get('type');

  return {
    error,
    errorCode,
    errorDescription,
    callbackType,
    hadRecoveryType: callbackType === 'recovery',
    hadCode: Boolean(searchParams.get('code')),
    hadAccessToken: Boolean(hashParams.get('access_token')),
  };
}

function scrubAuthCallbackParamsFromUrl(): void {
  const url = new URL(window.location.href);
  let changed = false;

  for (const key of AUTH_CALLBACK_PARAM_KEYS) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }

  const rawHash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
  if (rawHash) {
    const hashParams = new URLSearchParams(rawHash);
    let hashModified = false;
    for (const key of AUTH_CALLBACK_PARAM_KEYS) {
      if (hashParams.has(key)) {
        hashParams.delete(key);
        hashModified = true;
      }
    }
    if (hashModified) {
      const remaining = hashParams.toString();
      url.hash = remaining ? `#${remaining}` : '';
      changed = true;
    }
  }

  if (changed) {
    const cleanRelativeUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', cleanRelativeUrl);
  }
}

function formatRecoveryLinkErrorMessage(params: {
  errorCode?: string | null;
  errorDescription?: string | null;
  errorName?: string | null;
}): string {
  const code = params.errorCode?.toLowerCase() ?? '';
  const desc = params.errorDescription?.trim() ?? '';
  const lowerDesc = desc.toLowerCase();
  const errorName = params.errorName ?? '';

  if (
    code === 'otp_expired' ||
    lowerDesc.includes('expired') ||
    lowerDesc.includes('already been used')
  ) {
    return 'This password recovery link has expired or has already been used. Please request a new password reset link.';
  }

  if (
    code === 'access_denied' ||
    code === 'otp_disabled' ||
    code === 'flow_state_not_found' ||
    code === 'flow_state_expired' ||
    code === 'pkce_code_verifier_not_found' ||
    errorName === 'AuthPKCECodeVerifierMissingError'
  ) {
    return 'This password recovery link is invalid or cannot be verified in this session. Please request a new password reset link.';
  }

  if (desc) {
    return `Password recovery link could not be verified (${desc}). Please request a new password reset link.`;
  }

  return 'This password recovery link is invalid or has expired. Please request a new password reset link.';
}

function parseAdminSectionFromUrl(): AdminSection {
  if (typeof window === 'undefined') return 'overview';
  const rawHash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (
    rawHash === 'employees' ||
    rawHash === 'reports' ||
    rawHash === 'leaves' ||
    rawHash === 'settings' ||
    rawHash === 'overview'
  ) {
    return rawHash;
  }
  const path = window.location.pathname.toLowerCase();
  if (path.includes('employee')) return 'employees';
  if (path.includes('report')) return 'reports';
  if (path.includes('leave')) return 'leaves';
  if (path.includes('setting')) return 'settings';
  return 'overview';
}

export function App() {
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [verifiedRole, setVerifiedRole] = useState<UserRole | null>(null);
  const [verifiedProfile, setVerifiedProfile] = useState<VerifiedProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminSection, setAdminSection] = useState<AdminSection>(() => parseAdminSectionFromUrl());

  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [passwordResetNotice, setPasswordResetNotice] = useState<string | null>(null);
  const recoveryTriggeredRef = useRef(false);
  const verifyInFlightRef = useRef<Promise<LoginVerificationResult> | null>(null);
  const verifiedUserIdRef = useRef<string | null>(null);
  const verifiedProfileRef = useRef<VerifiedProfile | null>(null);
  const verifiedRoleRef = useRef<UserRole | null>(null);

  useEffect(() => {
    verifiedProfileRef.current = verifiedProfile;
  }, [verifiedProfile]);

  useEffect(() => {
    verifiedRoleRef.current = verifiedRole;
  }, [verifiedRole]);

  const handleAdminNavigate = useCallback((section: AdminSection) => {
    setAdminSection(section);
    if (window.location.hash !== `#${section}`) {
      window.history.pushState({ adminSection: section }, '', `#${section}`);
    }
  }, []);

  useEffect(() => {
    const handleUrlChange = () => {
      const targetSection = parseAdminSectionFromUrl();
      setAdminSection(targetSection);
    };

    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);

    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  const { isOnline, reconnected } = useNetworkStatus();

  const [directoryProfiles, setDirectoryProfiles] = useState<DirectoryProfile[]>([]);
  const [hasLoadedDirectory, setHasLoadedDirectory] = useState(false);
  const [isLoadingDirectory, setIsLoadingDirectory] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);

  // Personal attendance records fetched from public.attendance via RLS + Edge Functions
  const [ownAttendanceRows, setOwnAttendanceRows] = useState<AttendanceRecordRow[]>([]);
  const [hasLoadedOwnAttendance, setHasLoadedOwnAttendance] = useState(false);
  const [isLoadingOwnAttendance, setIsLoadingOwnAttendance] = useState(false);
  const [ownAttendanceError, setOwnAttendanceError] = useState<string | null>(null);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [attendanceActionFeedback, setAttendanceActionFeedback] =
    useState<AttendanceActionFeedback | null>(null);

  const [adminTodayAttendanceRows, setAdminTodayAttendanceRows] = useState<
    AttendanceRecordRow[]
  >([]);
  const [adminCorrectionOverrides, setAdminCorrectionOverrides] = useState<
    Record<string, Partial<TodayAttendanceRecord>>
  >({});

  const [auditHistory, setAuditHistory] = useState<AttendanceAuditEntry[]>(
    () => createInitialAuditHistory()
  );
  const [adminLeaveRequests, setAdminLeaveRequests] = useState<LeaveRequest[]>([]);
  const [employeeLeaveRequests, setEmployeeLeaveRequests] = useState<LeaveRequest[]>([]);
  const [companyHolidays, setCompanyHolidays] = useState<CompanyHoliday[]>([]);
  const [isSubmittingLeave, setIsSubmittingLeave] = useState(false);
  const [isCancellingLeave, setIsCancellingLeave] = useState(false);
  const [isReviewingLeave, setIsReviewingLeave] = useState(false);
  const [isLoadingLeaves, setIsLoadingLeaves] = useState(false);
  const [settings, setSettings] = useState<AttendanceSettings>(DEFAULT_SETTINGS);
  const [employeeRegularizations, setEmployeeRegularizations] = useState<RegularizationRequest[]>([]);
  const [adminRegularizations, setAdminRegularizations] = useState<RegularizationRequest[]>([]);
  const [isSubmittingReg, setIsSubmittingReg] = useState(false);
  const [isReviewingReg, setIsReviewingReg] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [todayIstDate, setTodayIstDate] = useState(() => formatIstIsoDate(new Date()));
  const [isTodaySunday, setIsTodaySunday] = useState(() => isSundayInIst(new Date()));
  const [defaultJoinedDate] = useState(() => formatIstIsoDate(new Date()));

  const pushToast = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastItem['variant'] = 'success'
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAuthState = useCallback(() => {
    clearCachedVerifiedProfile();
    verifiedProfileRef.current = null;
    verifiedRoleRef.current = null;
    verifiedUserIdRef.current = null;
    setIsSignedIn(false);
    setVerifiedRole(null);
    setVerifiedProfile(null);
    setDirectoryProfiles([]);
    setHasLoadedDirectory(false);
    setIsLoadingDirectory(false);
    setDirectoryError(null);
    setOwnAttendanceRows([]);
    setHasLoadedOwnAttendance(false);
    setIsLoadingOwnAttendance(false);
    setOwnAttendanceError(null);
    setIsCheckingIn(false);
    setIsCheckingOut(false);
    setAttendanceActionFeedback(null);
    setAdminTodayAttendanceRows([]);
    setAdminCorrectionOverrides({});
    setEmployeeRegularizations([]);
    setAdminRegularizations([]);
    setAdminLeaveRequests([]);
    setEmployeeLeaveRequests([]);
    setCompanyHolidays([]);
  }, []);

  const verifyAuthenticatedSession = useCallback(
    (options?: {
      announce?: boolean;
      silentIfNoSession?: boolean;
    }): Promise<LoginVerificationResult> => {
      if (verifyInFlightRef.current) {
        return verifyInFlightRef.current;
      }

      const run = (async (): Promise<LoginVerificationResult> => {
        if (
          preMountPasswordRecovery ||
          recoveryTriggeredRef.current ||
          hasRecoveryStorageFlag()
        ) {
          clearAuthState();
          return {
            ok: false,
            error: 'Complete or cancel password recovery before accessing a dashboard.',
          };
        }

        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError || !sessionData.session) {
          clearAuthState();
          if (options?.silentIfNoSession) {
            return { ok: false };
          }
          return {
            ok: false,
            error: sessionError?.message || 'No active authentication session found.',
          };
        }

        if (isRecoveryJwtSession(sessionData.session)) {
          preMountPasswordRecovery = false;
          recoveryTriggeredRef.current = true;
          setRecoveryStorageFlag();
          clearAuthState();
          setIsRecoveryMode(true);
          return {
            ok: false,
            error: 'Complete or cancel password recovery before accessing a dashboard.',
          };
        }

        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) {
          if (isNetworkError(userError) || !navigator.onLine) {
            // Distinguish network failures from genuine authentication failures.
            // Never clear a valid locally stored session just because the internet is unavailable.
            if (verifiedProfileRef.current) {
              return { ok: true };
            }
            const cached = getCachedVerifiedProfile();
            if (cached) {
              if (cached.id === sessionData.session.user.id) {
                verifiedProfileRef.current = cached;
                verifiedRoleRef.current = cached.role;
                verifiedUserIdRef.current = cached.id;
                setVerifiedProfile(cached);
                setVerifiedRole(cached.role);
                setIsSignedIn(true);
                return { ok: true };
              } else {
                // Different account detected in session (account switching): purge stale cache
                clearCachedVerifiedProfile();
              }
            }
            return {
              ok: false,
              error: 'You are currently offline. Connect to the internet to verify your session.',
            };
          }

          if (
            (userError && isInvalidSessionError(userError)) ||
            (!userError && !userData.user)
          ) {
            await signOutSafely();
          }
          clearAuthState();
          const msg =
            userError?.message ||
            'Unable to verify your authentication session. Please sign in again.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }

        const authUser = userData.user;
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select(
            'id, employee_code, full_name, email, role, department, job_title, is_active'
          )
          .eq('id', authUser.id)
          .maybeSingle();

        if (profileError || !profileData) {
          if (isNetworkError(profileError) || !navigator.onLine) {
            if (verifiedProfileRef.current) {
              return { ok: true };
            }
            const cached = getCachedVerifiedProfile();
            if (cached) {
              if (cached.id === authUser.id) {
                verifiedProfileRef.current = cached;
                verifiedRoleRef.current = cached.role;
                verifiedUserIdRef.current = cached.id;
                setVerifiedProfile(cached);
                setVerifiedRole(cached.role);
                setIsSignedIn(true);
                return { ok: true };
              } else {
                clearCachedVerifiedProfile();
              }
            }
            return {
              ok: false,
              error: 'You are currently offline. Connect to the internet to verify your profile.',
            };
          }

          await signOutSafely();
          clearAuthState();
          const msg =
            profileError?.message ||
            'Your user profile could not be verified. Access denied.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }

        const raw = profileData as RawProfileRow;

        if (typeof raw.id !== 'string' || raw.id !== authUser.id) {
          await signOutSafely();
          clearAuthState();
          const msg = 'Profile verification mismatch. Access denied.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }

        if (raw.is_active !== true) {
          await signOutSafely();
          clearAuthState();
          const msg = 'Your account is inactive. Please contact your administrator.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }

        if (raw.role !== 'admin' && raw.role !== 'employee') {
          await signOutSafely();
          clearAuthState();
          const msg = 'Your account does not have a valid role assigned. Access denied.';
          setAuthError(msg);
          return { ok: false, error: msg };
        }

        const verified: VerifiedProfile = {
          id: raw.id,
          employee_code:
            typeof raw.employee_code === 'string' && raw.employee_code.trim()
              ? raw.employee_code.trim().toUpperCase()
              : authUser.id,
          full_name:
            typeof raw.full_name === 'string' && raw.full_name.trim()
              ? raw.full_name.trim()
              : authUser.email ?? 'User',
          email:
            typeof raw.email === 'string' && raw.email.trim()
              ? raw.email.trim()
              : authUser.email ?? '',
          role: raw.role,
          department:
            typeof raw.department === 'string' && raw.department.trim()
              ? raw.department.trim()
              : 'Engineering',
          job_title:
            typeof raw.job_title === 'string' && raw.job_title.trim()
              ? raw.job_title.trim()
              : 'Team Member',
          is_active: true,
        };

        const isNewUserSession = verifiedUserIdRef.current !== verified.id;
        verifiedUserIdRef.current = verified.id;
        verifiedProfileRef.current = verified;
        verifiedRoleRef.current = verified.role;
        setCachedVerifiedProfile(verified);

        setAuthError(null);
        setRecoveryError(null);
        setPasswordResetNotice(null);
        setVerifiedProfile(verified);
        setVerifiedRole(verified.role);
        if (isNewUserSession) {
          setAdminSection(parseAdminSectionFromUrl());
        }
        setIsSignedIn(true);

        if (options?.announce) {
          pushToast(
            verified.role === 'admin'
              ? 'Signed in to Admin Console'
              : 'Signed in to Employee Portal',
            `Welcome, ${verified.full_name} (${verified.employee_code}).`,
            'success'
          );
        }

        return { ok: true };
      })().finally(() => {
        verifyInFlightRef.current = null;
      });

      verifyInFlightRef.current = run;
      return run;
    },
    [clearAuthState, pushToast]
  );

  useEffect(() => {
    let cancelled = false;
    const urlSnapshot = readAuthCallbackSnapshot();

    const activateRecoveryMode = () => {
      preMountPasswordRecovery = false;
      recoveryTriggeredRef.current = true;
      setRecoveryStorageFlag();
      clearAuthState();
      setIsRecoveryMode(true);
      setRecoveryError(null);
      setPasswordResetNotice(null);
      setAuthError(null);
      scrubAuthCallbackParamsFromUrl();
    };

    const clearRecoveryState = () => {
      preMountPasswordRecovery = false;
      recoveryTriggeredRef.current = false;
      clearRecoveryStorageFlag();
      setIsRecoveryMode(false);
    };

    const validateCurrentSession = async (): Promise<{
      hasSession: boolean;
      isRecoverySession: boolean;
    }> => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        return {
          hasSession: false,
          isRecoverySession: false,
        };
      }

      const isRecoverySession = isRecoveryJwtSession(sessionData.session);
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (
        (userError && !isNetworkError(userError) && isInvalidSessionError(userError)) ||
        (!userError && !userData.user && navigator.onLine)
      ) {
        await supabase.auth.signOut({ scope: 'local' });
        return {
          hasSession: false,
          isRecoverySession: false,
        };
      }

      return {
        hasSession: true,
        isRecoverySession,
      };
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;

      if (event === 'PASSWORD_RECOVERY' && session) {
        activateRecoveryMode();
        return;
      }

      if (event === 'SIGNED_OUT') {
        clearRecoveryState();
        clearAuthState();
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (
          isRecoveryJwtSession(session) ||
          hasRecoveryStorageFlag() ||
          recoveryTriggeredRef.current
        ) {
          clearAuthState();
          if (isRecoveryJwtSession(session) && session) {
            activateRecoveryMode();
          }
          return;
        }

        window.setTimeout(() => {
          if (!cancelled) {
            void verifyAuthenticatedSession({
              announce: false,
              silentIfNoSession: true,
            });
          }
        }, 0);
      }
    });

    const inspectAuthAndRecoveryState = async () => {
      try {
        const hasUrlError = Boolean(
          urlSnapshot.error ||
            urlSnapshot.errorCode ||
            urlSnapshot.errorDescription
        );
        const isNonRecoveryType =
          Boolean(urlSnapshot.callbackType) && !urlSnapshot.hadRecoveryType;
        const hasRecoveryCallbackParams = Boolean(
          hasUrlError ||
            urlSnapshot.hadRecoveryType ||
            urlSnapshot.hadCode ||
            (urlSnapshot.hadAccessToken && !isNonRecoveryType)
        );

        if (hasUrlError) {
          clearRecoveryState();
          clearAuthState();
          scrubAuthCallbackParamsFromUrl();
          setRecoveryError(
            formatRecoveryLinkErrorMessage({
              errorCode: urlSnapshot.errorCode,
              errorDescription: urlSnapshot.errorDescription,
            })
          );
          return;
        }

        const { error: initError } = await supabase.auth.initialize();
        if (cancelled) return;

        if (initError && hasRecoveryCallbackParams) {
          clearRecoveryState();
          clearAuthState();
          scrubAuthCallbackParamsFromUrl();
          setRecoveryError(
            formatRecoveryLinkErrorMessage({
              errorCode: urlSnapshot.errorCode,
              errorDescription: urlSnapshot.errorDescription ?? initError.message,
              errorName: initError.name,
            })
          );
          return;
        }

        if (
          hasRecoveryCallbackParams &&
          !preMountPasswordRecovery &&
          !recoveryTriggeredRef.current
        ) {
          // GoTrueClient dispatches PASSWORD_RECOVERY via setTimeout(..., 0) after
          // initialize() finishes saving the session. Yield one macrotask first so
          // valid recovery links enter recovery mode cleanly without false errors.
          await new Promise<void>((resolve) => {
            window.setTimeout(resolve, 0);
          });
          if (cancelled) return;
        }

        if (preMountPasswordRecovery || recoveryTriggeredRef.current) {
          const check = await validateCurrentSession();
          if (cancelled) return;
          if (check.hasSession) {
            activateRecoveryMode();
          } else {
            clearRecoveryState();
            clearAuthState();
            scrubAuthCallbackParamsFromUrl();
            setRecoveryError(
              'This password recovery link is invalid or has expired. Please request a new password reset link.'
            );
          }
          return;
        }

        if (hasRecoveryCallbackParams) {
          clearRecoveryState();
          clearAuthState();
          scrubAuthCallbackParamsFromUrl();
          setRecoveryError(
            urlSnapshot.hadCode
              ? 'This password recovery link could not be verified in this browser session or has expired. Please request a new password reset link.'
              : 'This password recovery link is invalid or has expired. Please request a new password reset link.'
          );
          return;
        }

        const hasPersistedRecoveryFlag = hasRecoveryStorageFlag();
        const check = await validateCurrentSession();
        if (cancelled) return;

        if (hasPersistedRecoveryFlag || check.isRecoverySession) {
          if (check.hasSession) {
            activateRecoveryMode();
          } else {
            clearRecoveryState();
            clearAuthState();
            setRecoveryError(
              'Your password recovery session has expired or is no longer valid. Please request a new password reset link.'
            );
          }
          return;
        }

        if (check.hasSession) {
          await verifyAuthenticatedSession({
            announce: false,
            silentIfNoSession: true,
          });
        } else {
          clearAuthState();
        }
      } catch (err) {
        if (cancelled) return;
        const hasAnyCallback = Boolean(
          urlSnapshot.error ||
            urlSnapshot.errorCode ||
            urlSnapshot.errorDescription ||
            urlSnapshot.hadRecoveryType ||
            urlSnapshot.hadCode ||
            urlSnapshot.hadAccessToken
        );
        if ((hasAnyCallback || hasRecoveryStorageFlag()) && !recoveryTriggeredRef.current) {
          clearRecoveryState();
          clearAuthState();
          scrubAuthCallbackParamsFromUrl();
          setRecoveryError(
            formatRecoveryLinkErrorMessage({
              errorDescription: err instanceof Error ? err.message : null,
            })
          );
        } else {
          clearAuthState();
        }
      } finally {
        if (!cancelled) {
          setIsAuthChecking(false);
        }
      }
    };

    void inspectAuthAndRecoveryState();

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [clearAuthState, verifyAuthenticatedSession]);

  useEffect(() => {
    if (
      isSignedIn &&
      (isRecoveryMode ||
        hasRecoveryStorageFlag() ||
        preMountPasswordRecovery ||
        recoveryTriggeredRef.current ||
        !verifiedProfile ||
        !verifiedProfile.is_active ||
        (verifiedRole !== 'admin' && verifiedRole !== 'employee'))
    ) {
      clearAuthState();
    }
  }, [clearAuthState, isRecoveryMode, isSignedIn, verifiedProfile, verifiedRole]);

  const handleRecoveryComplete = useCallback(() => {
    preMountPasswordRecovery = false;
    recoveryTriggeredRef.current = false;
    clearRecoveryStorageFlag();
    scrubAuthCallbackParamsFromUrl();
    setIsRecoveryMode(false);
    clearAuthState();
    setRecoveryError(null);
    setAuthError(null);
    setPasswordResetNotice(
      'Your password has been updated and your recovery session was closed. Please sign in with your new password.'
    );
    pushToast(
      'Password updated',
      'Signed out of recovery session. Please sign in with your new password.',
      'success'
    );
  }, [clearAuthState, pushToast]);

  const handleCancelRecovery = useCallback(async () => {
    preMountPasswordRecovery = false;
    recoveryTriggeredRef.current = false;
    clearRecoveryStorageFlag();
    await signOutSafely();
    scrubAuthCallbackParamsFromUrl();
    setIsRecoveryMode(false);
    clearAuthState();
    setRecoveryError(null);
    setAuthError(null);
    pushToast('Returned to Login', 'Password recovery session closed.', 'info');
  }, [clearAuthState, pushToast]);

  const employees = useMemo<Employee[]>(
    () =>
      directoryProfiles.map((profile, idx) => {
        const dept = VALID_DEPARTMENTS.includes(profile.department as Department)
          ? (profile.department as Department)
          : 'Engineering';
        return {
          id: profile.employee_code,
          name: profile.full_name,
          email: profile.email,
          role: profile.job_title,
          department: dept,
          accountStatus: profile.is_active ? 'Active' : 'Inactive',
          shift: '10:00 AM – 04:00 PM IST',
          location: 'mentorLive Office',
          joinedDate: profile.joined_date ?? defaultJoinedDate,
          avatarColor: DIRECTORY_AVATAR_COLORS[idx % DIRECTORY_AVATAR_COLORS.length],
        };
      }),
    [directoryProfiles, defaultJoinedDate]
  );

  const activeEmployee = useMemo((): Employee => {
    if (verifiedProfile) {
      const dept = VALID_DEPARTMENTS.includes(verifiedProfile.department as Department)
        ? (verifiedProfile.department as Department)
        : 'Engineering';

      return {
        id: verifiedProfile.employee_code,
        name: verifiedProfile.full_name,
        email: verifiedProfile.email,
        role: verifiedProfile.job_title,
        department: dept,
        accountStatus: verifiedProfile.is_active ? 'Active' : 'Inactive',
        shift: '10:00 AM – 04:00 PM IST',
        location: 'mentorLive Office',
        joinedDate: defaultJoinedDate,
        avatarColor: 'bg-violet-600',
      };
    }

    return {
      id: '',
      name: '',
      email: '',
      role: '',
      department: 'Engineering',
      accountStatus: 'Inactive',
      shift: '10:00 AM – 04:00 PM IST',
      location: 'mentorLive Office',
      joinedDate: defaultJoinedDate,
      avatarColor: 'bg-violet-600',
    };
  }, [verifiedProfile, defaultJoinedDate]);

  const employeeHistory = useMemo<EmployeeHistoryRecord[]>(() => {
    if (!verifiedProfile) return [];
    return ownAttendanceRows.map((row) =>
      mapAttendanceRowToHistory(row, verifiedProfile.employee_code)
    );
  }, [ownAttendanceRows, verifiedProfile]);

  const todayAttendanceRow = useMemo(
    () =>
      ownAttendanceRows.find((row) => row.attendance_date === todayIstDate) ?? null,
    [ownAttendanceRows, todayIstDate]
  );

  const activePunch = useMemo(() => {
    const inDate = todayAttendanceRow?.check_in_at
      ? new Date(todayAttendanceRow.check_in_at)
      : null;
    const outDate = todayAttendanceRow?.check_out_at
      ? new Date(todayAttendanceRow.check_out_at)
      : null;

    return {
      checkInDate: inDate && !Number.isNaN(inDate.getTime()) ? inDate : null,
      checkOutDate: outDate && !Number.isNaN(outDate.getTime()) ? outDate : null,
    };
  }, [todayAttendanceRow]);

  const attendanceRecords = useMemo<TodayAttendanceRecord[]>(() => {
    const attendanceByUser = new Map<string, AttendanceRecordRow>();
    for (const row of adminTodayAttendanceRows) {
      attendanceByUser.set(row.user_id, row);
    }

    const rows: TodayAttendanceRecord[] = [];
    directoryProfiles.forEach((profile, idx) => {
      if (!profile.is_active) return;

      const attRow = attendanceByUser.get(profile.id);
      if (isTodaySunday && !attRow) return;

      const dept = VALID_DEPARTMENTS.includes(profile.department as Department)
        ? (profile.department as Department)
        : 'Engineering';
      const avatarColor =
        DIRECTORY_AVATAR_COLORS[idx % DIRECTORY_AVATAR_COLORS.length];

      const inDate = attRow?.check_in_at ? new Date(attRow.check_in_at) : null;
      const validIn = inDate && !Number.isNaN(inDate.getTime()) ? inDate : null;
      const outDate = attRow?.check_out_at ? new Date(attRow.check_out_at) : null;
      const validOut = outDate && !Number.isNaN(outDate.getTime()) ? outDate : null;

      let workingHours = '00h 00m';
      if (validIn && validOut) {
        workingHours = formatMinutesLabel(
          calculateNetWorkingMinutesFromDates(validIn, validOut)
        );
      } else if (validIn && !validOut) {
        workingHours = 'Pending Check-Out';
      }

      const baseRecord: TodayAttendanceRecord = {
        id: attRow?.id ?? `MISSING-${profile.id}`,
        employeeId: profile.employee_code,
        employeeName: profile.full_name,
        role: profile.job_title,
        department: dept,
        checkIn: validIn ? formatIstShortTime(validIn) : null,
        checkOut: validOut ? formatIstShortTime(validOut) : null,
        workingHours,
        status: attRow ? mapDbStatusToUiStatus(attRow.status) : 'Absent',
        location: 'mentorLive Office',
        avatarColor,
      };

      const override = adminCorrectionOverrides[baseRecord.id];
      rows.push(override ? { ...baseRecord, ...override } : baseRecord);
    });

    return rows;
  }, [directoryProfiles, adminTodayAttendanceRows, isTodaySunday, adminCorrectionOverrides]);

  const pendingLeavesCount = useMemo(
    () => adminLeaveRequests.filter((req) => req.status === 'Pending').length,
    [adminLeaveRequests]
  );

  const handleAuthenticated = useCallback(async (): Promise<LoginVerificationResult> => {
    return verifyAuthenticatedSession({ announce: true });
  }, [verifyAuthenticatedSession]);

  const handleLogout = useCallback(async () => {
    preMountPasswordRecovery = false;
    recoveryTriggeredRef.current = false;
    clearRecoveryStorageFlag();
    setIsRecoveryMode(false);
    clearAuthState();
    setAuthError(null);

    await signOutSafely();

    pushToast('Signed out', 'Returned to login screen.', 'info');
  }, [clearAuthState, pushToast]);

  const handleRefreshOwnAttendance = useCallback(async () => {
    const now = new Date();
    setTodayIstDate(formatIstIsoDate(now));
    setIsTodaySunday(isSundayInIst(now));
    setIsLoadingOwnAttendance(true);
    try {
      const result = await fetchOwnAttendanceRecords();
      if (result.ok) {
        setOwnAttendanceRows(result.data);
        setOwnAttendanceError(null);
      } else {
        setOwnAttendanceError(result.error);
      }
      setHasLoadedOwnAttendance(true);
    } finally {
      setIsLoadingOwnAttendance(false);
    }
  }, []);

  const prevOnlineRef = useRef<boolean>(isOnline);
  useEffect(() => {
    const wasOffline = !prevOnlineRef.current;
    prevOnlineRef.current = isOnline;

    if (wasOffline && isOnline) {
      // Reconnected: revalidate session with Supabase server and sync attendance records
      void verifyAuthenticatedSession({
        announce: false,
        silentIfNoSession: true,
      }).then((result) => {
        if (result.ok && verifiedRoleRef.current === 'employee') {
          void handleRefreshOwnAttendance();
        }
      });
    }
  }, [isOnline, verifyAuthenticatedSession, handleRefreshOwnAttendance]);

  const handleRefreshOwnRegularizations = useCallback(async () => {
    if (!verifiedProfile?.id) return;
    const result = await fetchEmployeeRegularizations(verifiedProfile.id);
    if (result.ok) {
      setEmployeeRegularizations(result.data);
    }
  }, [verifiedProfile]);

  const handleRefreshAdminRegularizations = useCallback(async () => {
    const result = await fetchAllRegularizations();
    if (result.ok) {
      setAdminRegularizations(result.data);
    }
  }, []);

  const handleRefreshOwnLeaves = useCallback(async () => {
    if (!verifiedProfile?.id) return;
    const [leavesResult, holidaysResult] = await Promise.all([
      fetchOwnLeaveRequests(verifiedProfile.id),
      fetchCompanyHolidays(),
    ]);
    if (leavesResult.ok) {
      setEmployeeLeaveRequests(leavesResult.data);
    }
    if (holidaysResult.ok) {
      setCompanyHolidays(holidaysResult.data);
    }
  }, [verifiedProfile]);

  const handleRefreshAdminLeaves = useCallback(async () => {
    setIsLoadingLeaves(true);
    try {
      const [leavesResult, holidaysResult] = await Promise.all([
        fetchAllLeaveRequests(),
        fetchCompanyHolidays(),
      ]);
      if (leavesResult.ok) {
        setAdminLeaveRequests(leavesResult.data);
      }
      if (holidaysResult.ok) {
        setCompanyHolidays(holidaysResult.data);
      }
    } finally {
      setIsLoadingLeaves(false);
    }
  }, []);

  const handleEmployeeCheckIn = useCallback(async (reason?: string) => {
    if (!navigator.onLine) {
      const msg = 'Internet connection required to record verified attendance.';
      setAttendanceActionFeedback({ type: 'error', message: msg });
      pushToast('Action blocked', msg, 'warning');
      return;
    }
    if (!verifiedProfile || verifiedProfile.is_active !== true) {
      return;
    }
    if (isCheckingIn || isCheckingOut) {
      return;
    }

    setAttendanceActionFeedback(null);
    setIsCheckingIn(true);

    try {
      const result = await performCheckIn(reason);
      if (!result.ok) {
        setAttendanceActionFeedback({ type: 'error', message: result.error });
        pushToast('Check-in rejected', result.error, 'warning');
        return;
      }

      const { attendance, arrivalStatus } = result.data;
      setTodayIstDate(attendance.attendance_date);
      setOwnAttendanceRows((prev) => [
        attendance,
        ...prev.filter(
          (row) =>
            row.id !== attendance.id &&
            row.attendance_date !== attendance.attendance_date
        ),
      ]);
      setOwnAttendanceError(null);
      setHasLoadedOwnAttendance(true);

      const formattedIn = attendance.check_in_at
        ? formatIstShortTime(new Date(attendance.check_in_at))
        : 'now';
      const arrivalLabel = arrivalStatus === 'late' ? 'Late' : 'Present';
      const message = `Checked in at ${formattedIn} IST (Arrival: ${arrivalLabel} · Incomplete until check-out).`;

      setAttendanceActionFeedback({ type: 'success', message });
      pushToast(
        `Checked in at ${formattedIn} IST`,
        `Arrival: ${arrivalLabel}. Status stays Incomplete until check-out.`,
        arrivalStatus === 'late' ? 'warning' : 'success'
      );

      void handleRefreshOwnRegularizations();
    } finally {
      setIsCheckingIn(false);
    }
  }, [verifiedProfile, isCheckingIn, isCheckingOut, pushToast, handleRefreshOwnRegularizations]);

  const handleEmployeeCheckOut = useCallback(async (reason?: string) => {
    if (!navigator.onLine) {
      const msg = 'Internet connection required to record verified attendance.';
      setAttendanceActionFeedback({ type: 'error', message: msg });
      pushToast('Action blocked', msg, 'warning');
      return;
    }
    if (!verifiedProfile || verifiedProfile.is_active !== true) {
      return;
    }
    if (isCheckingIn || isCheckingOut) {
      return;
    }

    setAttendanceActionFeedback(null);
    setIsCheckingOut(true);

    try {
      const result = await performCheckOut(reason);
      if (!result.ok) {
        setAttendanceActionFeedback({ type: 'error', message: result.error });
        pushToast('Check-out rejected', result.error, 'warning');
        return;
      }

      const updated = result.data;
      setTodayIstDate(updated.attendance_date);
      setOwnAttendanceRows((prev) => [
        updated,
        ...prev.filter(
          (row) =>
            row.id !== updated.id &&
            row.attendance_date !== updated.attendance_date
        ),
      ]);
      setOwnAttendanceError(null);
      setHasLoadedOwnAttendance(true);

      const formattedOut = updated.check_out_at
        ? formatIstShortTime(new Date(updated.check_out_at))
        : 'now';
      const finalUiStatus = mapDbStatusToUiStatus(updated.status);
      const message = `Checked out at ${formattedOut} IST · Final status: ${finalUiStatus}.`;

      setAttendanceActionFeedback({ type: 'success', message });
      pushToast(
        `Checked out at ${formattedOut} IST`,
        `Final attendance status: ${finalUiStatus}.`,
        'info'
      );

      void handleRefreshOwnRegularizations();
    } finally {
      setIsCheckingOut(false);
    }
  }, [verifiedProfile, isCheckingIn, isCheckingOut, pushToast, handleRefreshOwnRegularizations]);

  const handleRefreshDirectory = useCallback(async () => {
    setIsLoadingDirectory(true);
    try {
      const result = await fetchDirectoryProfiles();
      if (result.ok) {
        setDirectoryProfiles(result.data);
        setDirectoryError(null);
      } else {
        setDirectoryError(result.error);
      }
      setHasLoadedDirectory(true);
    } finally {
      setIsLoadingDirectory(false);
    }
  }, []);

  const handleCreateEmployee = useCallback(
    async (
      payload: CreateEmployeePayload
    ): Promise<ServiceResult<{ employeeCode: string; fullName: string }>> => {
      const result = await createEmployeeAccount(payload);
      if (!result.ok) {
        pushToast('Unable to create employee', result.error, 'warning');
        return result;
      }

      await handleRefreshDirectory();
      pushToast(
        'Employee created',
        `${result.data.fullName} (${result.data.employeeCode}) account provisioned.`,
        'success'
      );
      return result;
    },
    [handleRefreshDirectory, pushToast]
  );

  const handleUpdateEmployee = useCallback(
    async (
      profileId: string,
      payload: UpdateEmployeePayload
    ): Promise<ServiceResult<DirectoryProfile>> => {
      const result = await updateEmployeeProfile(profileId, payload);
      if (!result.ok) {
        pushToast('Unable to update employee', result.error, 'warning');
        return result;
      }

      setDirectoryProfiles((prev) =>
        prev
          .map((item) => (item.id === result.data.id ? result.data : item))
          .sort((a, b) => a.employee_code.localeCompare(b.employee_code))
      );

      setVerifiedProfile((prev) =>
        prev && prev.id === result.data.id
          ? {
              ...prev,
              employee_code: result.data.employee_code,
              full_name: result.data.full_name,
              department: result.data.department,
              job_title: result.data.job_title,
            }
          : prev
      );

      pushToast(
        'Employee profile updated',
        `${result.data.full_name} (${result.data.employee_code}) saved to database.`
      );
      return result;
    },
    [pushToast]
  );

  const handleToggleEmployeeActive = useCallback(
    async (
      profile: DirectoryProfile,
      nextIsActive: boolean
    ): Promise<ServiceResult<DirectoryProfile>> => {
      const result = await updateEmployeeActiveStatus(profile.id, nextIsActive);
      if (!result.ok) {
        pushToast('Status update failed', result.error, 'warning');
        return result;
      }

      setDirectoryProfiles((prev) =>
        prev.map((item) => (item.id === result.data.id ? result.data : item))
      );

      pushToast(
        nextIsActive ? 'Employee activated' : 'Employee deactivated',
        `${result.data.full_name} (${result.data.employee_code}) is now ${nextIsActive ? 'Active' : 'Inactive'}.`,
        nextIsActive ? 'success' : 'info'
      );
      return result;
    },
    [pushToast]
  );

  const handleApplyCorrection = (payload: ManualCorrectionPayload) => {
    if (!verifiedProfile || verifiedRole !== 'admin') return;
    const target = attendanceRecords.find((r) => r.id === payload.recordId);
    if (!target) return;

    const now = new Date();

    setAdminCorrectionOverrides((prev) => ({
      ...prev,
      [payload.recordId]: {
        checkIn: payload.newCheckIn,
        checkOut: payload.newCheckOut,
        workingHours: payload.newWorkingHours,
        status: payload.newStatus,
      },
    }));

    const todayShort = formatIstShortDate(now);
    const adminName = verifiedProfile.full_name;
    const adminEmail = verifiedProfile.email;

    const auditEntry: AttendanceAuditEntry = {
      id: `AUD-${Date.now()}`,
      timestampIst: `${todayShort} · ${formatIstShortTime(now)} IST`,
      adminName,
      adminEmail,
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousStatus: target.status,
      newStatus: payload.newStatus,
      previousCheckIn: target.checkIn,
      newCheckIn: payload.newCheckIn,
      previousCheckOut: target.checkOut,
      newCheckOut: payload.newCheckOut,
      reason: payload.reason,
    };

    setAuditHistory((prev) => [auditEntry, ...prev]);

    pushToast(
      'Attendance corrected & audited',
      `${target.employeeName} (${target.employeeId}) updated to ${payload.newStatus}.`
    );
  };

  const handleEmployeeSubmitLeave = useCallback(
    async (payload: SubmitLeavePayload): Promise<boolean> => {
      setIsSubmittingLeave(true);
      try {
        const result = await submitLeaveRequest(payload);
        if (!result.ok) {
          pushToast('Leave submission failed', result.error, 'warning');
          return false;
        }

        setEmployeeLeaveRequests((prev) => [
          result.data,
          ...prev.filter((r) => r.id !== result.data.id),
        ]);
        pushToast(
          'Leave application submitted',
          `Your ${payload.leave_type} request (${payload.working_days} working day${payload.working_days === 1 ? '' : 's'}) has been submitted for admin approval.`,
          'success'
        );
        return true;
      } finally {
        setIsSubmittingLeave(false);
      }
    },
    [pushToast]
  );

  const handleEmployeeCancelLeave = useCallback(
    async (requestId: string): Promise<boolean> => {
      setIsCancellingLeave(true);
      try {
        const result = await cancelLeaveRequest(requestId);
        if (!result.ok) {
          pushToast('Cancellation failed', result.error, 'warning');
          return false;
        }

        setEmployeeLeaveRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, status: 'Cancelled' } : r))
        );
        pushToast('Leave request cancelled', 'Your pending leave request has been cancelled.', 'info');
        return true;
      } finally {
        setIsCancellingLeave(false);
      }
    },
    [pushToast]
  );

  const handleAdminReviewLeave = useCallback(
    async (
      requestId: string,
      decision: 'approved' | 'rejected',
      adminComment?: string
    ): Promise<boolean> => {
      setIsReviewingLeave(true);
      try {
        const result = await reviewLeaveRequest({
          requestId,
          decision,
          adminComment,
        });

        if (!result.ok) {
          pushToast('Review failed', result.error, 'warning');
          return false;
        }

        setAdminLeaveRequests((prev) =>
          prev.map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  status: decision === 'approved' ? 'Approved' : 'Rejected',
                  reviewedBy: verifiedProfile?.full_name,
                  reviewedAt: new Date().toISOString(),
                  adminComment: adminComment || r.adminComment,
                }
              : r
          )
        );

        if (decision === 'approved') {
          const attResult = await fetchTodayAllAttendance(todayIstDate);
          if (attResult.ok) {
            setAdminTodayAttendanceRows(attResult.data);
          }
        }

        if (verifiedProfile) {
          const targetReq = adminLeaveRequests.find((r) => r.id === requestId);
          const auditEntry: AttendanceAuditEntry = {
            id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestampIst: formatIstShortTime(new Date()),
            adminName: verifiedProfile.full_name,
            adminEmail: verifiedProfile.email,
            employeeId: targetReq?.employeeId || 'Employee',
            employeeName: targetReq?.employeeName || 'Employee',
            previousStatus: 'Absent',
            newStatus: decision === 'approved' ? 'Leave' : 'Absent',
            previousCheckIn: null,
            newCheckIn: null,
            previousCheckOut: null,
            newCheckOut: null,
            reason: `Leave ${decision}: ${adminComment || targetReq?.reason || 'Administrator review decision'}`,
          };
          setAuditHistory((prev) => [auditEntry, ...prev]);
        }

        pushToast(
          `Leave request ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
          `Decision saved${decision === 'approved' ? ' and attendance marked as Leave' : ''}.`,
          decision === 'approved' ? 'success' : 'info'
        );

        return true;
      } finally {
        setIsReviewingLeave(false);
      }
    },
    [adminLeaveRequests, verifiedProfile, todayIstDate, pushToast]
  );

  const handleUpdateLeaveStatus = (requestId: string, nextStatus: LeaveStatus) => {
    setAdminLeaveRequests((prev) =>
      prev.map((req) =>
        req.id === requestId ? { ...req, status: nextStatus } : req
      )
    );

    pushToast(
      `Leave request ${nextStatus.toLowerCase()}`,
      `Request ${requestId} status updated.`,
      nextStatus === 'Declined' || nextStatus === 'Rejected' ? 'warning' : 'success'
    );
  };

  const handleSaveSettings = useCallback(
    async (nextSettings: AttendanceSettings) => {
      setIsSavingSettings(true);
      try {
        const result = await updateOfficeSettings(nextSettings);
        if (result.ok) {
          setSettings(result.data);
          pushToast(
            'Settings saved to database',
            'mentorLive Office schedule, Policy 2.0 parameters, summary recipient, and IP preferences updated.'
          );
        } else {
          setSettings(nextSettings);
          pushToast('Settings updated locally', result.error, 'warning');
        }
      } finally {
        setIsSavingSettings(false);
      }
    },
    [pushToast]
  );

  const handleSubmitRegularization = useCallback(
    async (payload: {
      attendance_id: string;
      regularization_type: RegularizationType;
      reason: string;
      proposed_checkout_at?: string | null;
    }): Promise<boolean> => {
      setIsSubmittingReg(true);
      try {
        const result = await submitRegularization(payload);
        if (!result.ok) {
          pushToast('Submission failed', result.error, 'warning');
          return false;
        }

        setEmployeeRegularizations((prev) => [
          result.data,
          ...prev.filter((r) => r.id !== result.data.id),
        ]);

        pushToast(
          'Regularization submitted',
          `${payload.regularization_type === 'late_check_in' ? 'Late check-in' : 'Early departure'} request submitted for administrator review.`,
          'success'
        );

        void handleRefreshOwnAttendance();
        return true;
      } finally {
        setIsSubmittingReg(false);
      }
    },
    [pushToast, handleRefreshOwnAttendance]
  );

  const handleReviewRegularization = useCallback(
    async (
      regularizationId: string,
      decision: 'approved' | 'rejected',
      reviewNote?: string
    ): Promise<boolean> => {
      setIsReviewingReg(true);
      try {
        const result = await reviewRegularization({
          regularization_id: regularizationId,
          decision,
          review_note: reviewNote,
        });

        if (!result.ok) {
          pushToast('Review failed', result.error, 'warning');
          return false;
        }

        setAdminRegularizations((prev) =>
          prev.map((r) => (r.id === regularizationId ? result.data.regularization : r))
        );

        if (result.data.attendance) {
          const updatedAtt = result.data.attendance;
          setAdminTodayAttendanceRows((prev) =>
            prev.map((row) => (row.id === updatedAtt.id ? updatedAtt : row))
          );
        }

        if (verifiedProfile) {
          const targetReq = adminRegularizations.find((r) => r.id === regularizationId);
          const auditEntry: AttendanceAuditEntry = {
            id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestampIst: formatIstShortTime(new Date()),
            adminName: verifiedProfile.full_name,
            adminEmail: verifiedProfile.email,
            employeeId: targetReq?.employee_code || targetReq?.user_id || 'Employee',
            employeeName: targetReq?.employee_name || 'Employee',
            previousStatus: 'Incomplete',
            newStatus: decision === 'approved' ? 'Present' : 'Half Day',
            previousCheckIn: null,
            newCheckIn: null,
            previousCheckOut: null,
            newCheckOut: null,
            reason: `Regularization ${decision}: ${reviewNote || targetReq?.reason || 'Admin review decision'}`,
          };
          setAuditHistory((prev) => [auditEntry, ...prev]);
        }

        pushToast(
          `Regularization ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
          `Request decision saved and attendance updated.`,
          decision === 'approved' ? 'success' : 'info'
        );

        return true;
      } finally {
        setIsReviewingReg(false);
      }
    },
    [adminRegularizations, verifiedProfile, pushToast]
  );

  const canAccessDashboard =
    isSignedIn &&
    !isAuthChecking &&
    !isRecoveryMode &&
    !hasRecoveryStorageFlag() &&
    verifiedProfile !== null &&
    verifiedProfile.is_active === true &&
    (verifiedRole === 'admin' || verifiedRole === 'employee');

  // Load office_settings from Supabase
  useEffect(() => {
    if (!canAccessDashboard) return;

    void fetchOfficeSettings().then((result) => {
      if (result.ok) {
        setSettings(result.data);
      }
    });
  }, [canAccessDashboard]);

  useEffect(() => {
    if (!canAccessDashboard || verifiedRole !== 'admin' || !verifiedProfile?.id) {
      return;
    }

    let cancelled = false;

    const loadAdminData = async () => {
      const [
        directoryResult,
        attendanceResult,
        regResult,
        leavesResult,
        holidaysResult,
      ] = await Promise.all([
        fetchDirectoryProfiles(),
        fetchTodayAllAttendance(todayIstDate),
        fetchAllRegularizations(),
        fetchAllLeaveRequests(),
        fetchCompanyHolidays(),
      ]);

      if (cancelled) return;

      if (directoryResult.ok) {
        setDirectoryProfiles(directoryResult.data);
        setDirectoryError(null);
      } else {
        setDirectoryError(directoryResult.error);
      }
      setHasLoadedDirectory(true);

      if (attendanceResult.ok) {
        setAdminTodayAttendanceRows(attendanceResult.data);
      } else {
        pushToast('Unable to load today attendance', attendanceResult.error, 'warning');
      }

      if (regResult.ok) {
        setAdminRegularizations(regResult.data);
      }

      if (leavesResult.ok) {
        setAdminLeaveRequests(leavesResult.data);
      }

      if (holidaysResult.ok) {
        setCompanyHolidays(holidaysResult.data);
      }
    };

    void loadAdminData();

    return () => {
      cancelled = true;
    };
  }, [canAccessDashboard, verifiedRole, verifiedProfile?.id, todayIstDate, pushToast]);

  useEffect(() => {
    if (!canAccessDashboard || verifiedRole !== 'employee' || !verifiedProfile?.id) {
      return;
    }

    let cancelled = false;

    const loadOwnAttendance = async () => {
      const [
        attendanceResult,
        regResult,
        leavesResult,
        holidaysResult,
      ] = await Promise.all([
        fetchOwnAttendanceRecords(),
        fetchEmployeeRegularizations(verifiedProfile.id),
        fetchOwnLeaveRequests(verifiedProfile.id),
        fetchCompanyHolidays(),
      ]);

      if (cancelled) return;

      if (attendanceResult.ok) {
        setOwnAttendanceRows(attendanceResult.data);
        setOwnAttendanceError(null);
      } else {
        setOwnAttendanceError(attendanceResult.error);
      }
      setHasLoadedOwnAttendance(true);

      if (regResult.ok) {
        setEmployeeRegularizations(regResult.data);
      }

      if (leavesResult.ok) {
        setEmployeeLeaveRequests(leavesResult.data);
      }

      if (holidaysResult.ok) {
        setCompanyHolidays(holidaysResult.data);
      }
    };

    void loadOwnAttendance();

    return () => {
      cancelled = true;
    };
  }, [canAccessDashboard, verifiedRole, verifiedProfile?.id]);

  const showDirectoryLoading =
    isLoadingDirectory ||
    (verifiedRole === 'admin' && !hasLoadedDirectory && !directoryError);

  const showOwnAttendanceLoading =
    isLoadingOwnAttendance ||
    (verifiedRole === 'employee' && !hasLoadedOwnAttendance && !ownAttendanceError);

  return (
    <>
      <OfflineBanner isOnline={isOnline} reconnected={reconnected} />
      {!canAccessDashboard ? (
        <LoginPage
          onAuthenticated={handleAuthenticated}
          onNotify={(title, desc) => pushToast(title, desc, 'info')}
          authError={authError}
          isRecoveryMode={isRecoveryMode}
          recoveryError={recoveryError}
          passwordResetNotice={passwordResetNotice}
          onClearAuthError={() => setAuthError(null)}
          onClearRecoveryError={() => setRecoveryError(null)}
          onClearPasswordResetNotice={() => setPasswordResetNotice(null)}
          onRecoveryComplete={handleRecoveryComplete}
          onCancelRecovery={() => {
            void handleCancelRecovery();
          }}
        />
      ) : verifiedRole === 'employee' ? (
        <EmployeeLayout
          employee={activeEmployee}
          onLogout={() => {
            void handleLogout();
          }}
        >
          <EmployeeDashboard
            employee={activeEmployee}
            history={employeeHistory}
            todayAttendanceId={todayAttendanceRow?.id ?? null}
            checkInDate={activePunch.checkInDate}
            checkOutDate={activePunch.checkOutDate}
            todayLogStatus={
              todayAttendanceRow ? mapDbStatusToUiStatus(todayAttendanceRow.status) : undefined
            }
            isLoadingAttendance={showOwnAttendanceLoading}
            attendanceError={ownAttendanceError}
            isCheckingIn={isCheckingIn}
            isCheckingOut={isCheckingOut}
            isOnline={isOnline}
            actionFeedback={attendanceActionFeedback}
            regularizations={employeeRegularizations}
            settings={settings}
            isSubmittingRegularization={isSubmittingReg}
            leaveRequests={employeeLeaveRequests}
            companyHolidays={companyHolidays}
            isSubmittingLeave={isSubmittingLeave}
            isCancellingLeave={isCancellingLeave}
            onCheckIn={handleEmployeeCheckIn}
            onCheckOut={handleEmployeeCheckOut}
            onSubmitRegularization={handleSubmitRegularization}
            onSubmitLeave={handleEmployeeSubmitLeave}
            onCancelLeave={handleEmployeeCancelLeave}
            onRefreshAttendance={handleRefreshOwnAttendance}
            onRefreshLeaves={handleRefreshOwnLeaves}
            onDismissActionFeedback={() => setAttendanceActionFeedback(null)}
          />
        </EmployeeLayout>
      ) : (
        <AdminLayout
          activeSection={adminSection}
          onNavigate={handleAdminNavigate}
          pendingLeavesCount={pendingLeavesCount}
          onLogout={() => {
            void handleLogout();
          }}
        >
          {adminSection === 'overview' && (
            <AdminDashboard
              employees={employees}
              attendanceRecords={attendanceRecords}
              auditHistory={auditHistory}
              pendingLeavesCount={pendingLeavesCount}
              dailySummaryRecipient={settings.dailySummaryRecipient}
              dailySummaryTimeIst={settings.dailySummaryTimeIst}
              regularizations={adminRegularizations}
              isReviewingRegularization={isReviewingReg}
              onNavigate={handleAdminNavigate}
              onApplyCorrection={handleApplyCorrection}
              onReviewRegularization={handleReviewRegularization}
              onRefreshRegularizations={handleRefreshAdminRegularizations}
            />
          )}
          {adminSection === 'employees' && (
            <EmployeeManagementPage
              profiles={directoryProfiles}
              currentUserId={verifiedProfile?.id ?? ''}
              isLoading={showDirectoryLoading}
              error={directoryError}
              onRefresh={handleRefreshDirectory}
              onCreateEmployee={handleCreateEmployee}
              onUpdateEmployee={handleUpdateEmployee}
              onToggleActiveStatus={handleToggleEmployeeActive}
            />
          )}
          {adminSection === 'reports' && (
            <AttendanceReportsPage
              employees={employees}
              attendanceRecords={attendanceRecords}
              dailySummaryRecipient={settings.dailySummaryRecipient}
              dailySummaryTimeIst={settings.dailySummaryTimeIst}
              settings={settings}
              onNotify={(title, desc) => pushToast(title, desc, 'info')}
            />
          )}
          {adminSection === 'leaves' && (
            <LeaveManagementPage
              leaveRequests={adminLeaveRequests}
              isLoading={isLoadingLeaves}
              isReviewing={isReviewingLeave}
              onReviewLeave={handleAdminReviewLeave}
              onRefresh={handleRefreshAdminLeaves}
              onUpdateLeaveStatus={handleUpdateLeaveStatus}
            />
          )}
          {adminSection === 'settings' && (
            <SettingsPage
              settings={settings}
              isAdmin={verifiedRole === 'admin'}
              isSaving={isSavingSettings}
              onSaveSettings={handleSaveSettings}
            />
          )}
        </AdminLayout>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default App;
