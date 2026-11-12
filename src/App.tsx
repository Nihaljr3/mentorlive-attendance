import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccountStatus,
  AdminSection,
  AttendanceAuditEntry,
  AttendanceSettings,
  Employee,
  EmployeeHistoryRecord,
  LeaveRequest,
  LeaveStatus,
  ToastItem,
  TodayAttendanceRecord,
  UserRole,
} from './types/attendance';
import {
  DEFAULT_SETTINGS,
  INITIAL_EMPLOYEES,
  OFFICE_CONFIG,
  SINGLE_ADMIN,
  createInitialAuditHistory,
  createInitialEmployeeHistory,
  createInitialLeaveRequests,
  createInitialTodayAttendance,
} from './data/mockData';
import {
  calculateNetWorkingMinutes,
  classifyCheckInDate,
  createIstDateAtTime,
  formatIstShortDate,
  formatIstShortTime,
  formatMinutesLabel,
  getCheckInEligibility,
  getIstDateParts,
  isSundayInIst,
} from './utils/attendanceUtils';
import { supabase } from './utils/supabase';
import { LoginPage } from './pages/LoginPage';
import { EmployeeDashboard } from './pages/EmployeeDashboard';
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

interface AuthCallbackSnapshot {
  error: string | null;
  errorCode: string | null;
  errorDescription: string | null;
  callbackType: string | null;
  hadRecoveryType: boolean;
  hadCode: boolean;
  hadAccessToken: boolean;
}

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

let preMountPasswordRecovery = false;
const preMountAuthSubscription = supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) {
    preMountPasswordRecovery = true;
  } else if (event === 'SIGNED_OUT') {
    preMountPasswordRecovery = false;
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

interface PunchRecord {
  checkInDate: Date | null;
  checkOutDate: Date | null;
}

function buildInitialPunchMap(
  records: TodayAttendanceRecord[],
  referenceDate: Date = new Date()
): Record<string, PunchRecord> {
  const map: Record<string, PunchRecord> = {};
  const nowMs = referenceDate.getTime();

  for (const row of records) {
    if (!row.checkIn) continue;
    const inDate = createIstDateAtTime(referenceDate, row.checkIn);
    if (!inDate || inDate.getTime() > nowMs) continue;

    let outDate: Date | null = null;
    if (row.checkOut) {
      const parsedOut = createIstDateAtTime(referenceDate, row.checkOut);
      if (!parsedOut || parsedOut.getTime() > nowMs) continue;
      outDate = parsedOut;
    }

    map[row.employeeId] = {
      checkInDate: inDate,
      checkOutDate: outDate,
    };
  }

  return map;
}

export function App() {
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [role, setRole] = useState<UserRole>('employee');
  const [activeEmployeeId, setActiveEmployeeId] = useState('ML-1001');
  const [adminSection, setAdminSection] = useState<AdminSection>('overview');

  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [passwordResetNotice, setPasswordResetNotice] = useState<string | null>(null);
  const recoveryTriggeredRef = useRef(false);

  const [employees, setEmployees] = useState<Employee[]>(INITIAL_EMPLOYEES);
  const [attendanceRecords, setAttendanceRecords] = useState<TodayAttendanceRecord[]>(
    () => createInitialTodayAttendance()
  );
  const [employeeHistory, setEmployeeHistory] = useState<EmployeeHistoryRecord[]>(
    () => createInitialEmployeeHistory()
  );
  const [auditHistory, setAuditHistory] = useState<AttendanceAuditEntry[]>(
    () => createInitialAuditHistory()
  );
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(
    () => createInitialLeaveRequests()
  );
  const [settings, setSettings] = useState<AttendanceSettings>(DEFAULT_SETTINGS);
  const [punchByEmployee, setPunchByEmployee] = useState<Record<string, PunchRecord>>(
    () => buildInitialPunchMap(createInitialTodayAttendance())
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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

  useEffect(() => {
    let cancelled = false;
    const urlSnapshot = readAuthCallbackSnapshot();

    const activateRecoveryMode = () => {
      preMountPasswordRecovery = false;
      recoveryTriggeredRef.current = true;
      setIsSignedIn(false);
      setIsRecoveryMode(true);
      setRecoveryError(null);
      setPasswordResetNotice(null);
      scrubAuthCallbackParamsFromUrl();
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;

      if (event === 'PASSWORD_RECOVERY' && session) {
        activateRecoveryMode();
      } else if (event === 'SIGNED_OUT') {
        preMountPasswordRecovery = false;
        recoveryTriggeredRef.current = false;
        setIsRecoveryMode(false);
      }
    });

    const inspectRecoveryState = async () => {
      if (preMountPasswordRecovery) {
        activateRecoveryMode();
        return;
      }

      try {
        const { error: initError } = await supabase.auth.initialize();
        if (cancelled) return;

        if (preMountPasswordRecovery) {
          activateRecoveryMode();
          return;
        }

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

        if (!hasRecoveryCallbackParams || recoveryTriggeredRef.current) {
          return;
        }

        if (initError || hasUrlError) {
          scrubAuthCallbackParamsFromUrl();
          setIsSignedIn(false);
          setIsRecoveryMode(false);
          setRecoveryError(
            formatRecoveryLinkErrorMessage({
              errorCode: urlSnapshot.errorCode,
              errorDescription:
                urlSnapshot.errorDescription ?? initError?.message ?? null,
              errorName: initError?.name ?? null,
            })
          );
          return;
        }

        // GoTrueClient dispatches PASSWORD_RECOVERY via setTimeout(..., 0) after
        // initialize() finishes saving the session. Yield one macrotask first so
        // valid recovery links enter recovery mode cleanly without false errors.
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 0);
        });
        if (cancelled) return;

        if (preMountPasswordRecovery) {
          activateRecoveryMode();
          return;
        }

        if (recoveryTriggeredRef.current) {
          return;
        }

        scrubAuthCallbackParamsFromUrl();
        setIsSignedIn(false);
        setIsRecoveryMode(false);
        setRecoveryError(
          urlSnapshot.hadCode
            ? 'This password recovery link could not be verified in this browser session or has expired. Please request a new password reset link.'
            : 'This password recovery link is invalid or has expired. Please request a new password reset link.'
        );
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
        if (hasAnyCallback && !recoveryTriggeredRef.current) {
          scrubAuthCallbackParamsFromUrl();
          setIsSignedIn(false);
          setIsRecoveryMode(false);
          setRecoveryError(
            formatRecoveryLinkErrorMessage({
              errorDescription: err instanceof Error ? err.message : null,
            })
          );
        }
      }
    };

    void inspectRecoveryState();

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const handleRecoveryComplete = useCallback(() => {
    preMountPasswordRecovery = false;
    recoveryTriggeredRef.current = false;
    scrubAuthCallbackParamsFromUrl();
    setIsRecoveryMode(false);
    setIsSignedIn(false);
    setRecoveryError(null);
    setPasswordResetNotice(
      'Your password has been updated and your recovery session was closed. Please sign in with your new password.'
    );
    pushToast(
      'Password updated',
      'Signed out of recovery session. Please sign in with your new password.',
      'success'
    );
  }, [pushToast]);

  const handleCancelRecovery = useCallback(async () => {
    preMountPasswordRecovery = false;
    recoveryTriggeredRef.current = false;
    const { error } = await supabase.auth.signOut();
    if (error) {
      await supabase.auth.signOut({ scope: 'local' });
    }
    scrubAuthCallbackParamsFromUrl();
    setIsRecoveryMode(false);
    setIsSignedIn(false);
    setRecoveryError(null);
    pushToast('Returned to Login', 'Password recovery session closed.', 'info');
  }, [pushToast]);

  const activeEmployee = useMemo(() => {
    const matched = employees.find(
      (emp) => emp.id.toUpperCase() === activeEmployeeId.toUpperCase()
    );
    return matched ?? employees[0];
  }, [employees, activeEmployeeId]);

  const activePunch: PunchRecord = punchByEmployee[activeEmployee.id] ?? {
    checkInDate: null,
    checkOutDate: null,
  };

  const pendingLeavesCount = useMemo(
    () => leaveRequests.filter((req) => req.status === 'Pending').length,
    [leaveRequests]
  );

  const handleLogin = (chosenRole: UserRole, enteredId: string) => {
    if (isRecoveryMode) return;
    setRecoveryError(null);
    setPasswordResetNotice(null);
    setRole(chosenRole);
    setAdminSection('overview');

    if (chosenRole === 'employee') {
      const matched = employees.find(
        (emp) => emp.id.toUpperCase() === enteredId.toUpperCase()
      );
      const targetEmployee = matched ?? employees[0];
      setActiveEmployeeId(targetEmployee.id);
      pushToast(
        'Opened Employee Portal (Demo)',
        `Previewing ${targetEmployee.name} (${targetEmployee.id}) — personal records only.`,
        'info'
      );
    } else {
      pushToast(
        'Opened Admin Console (Demo)',
        `Previewing ${SINGLE_ADMIN.name} (${SINGLE_ADMIN.email}).`,
        'info'
      );
    }

    setIsSignedIn(true);
  };

  const handleLogout = () => {
    setIsSignedIn(false);
    pushToast('Returned to Login', 'Exited demo preview session.', 'info');
  };

  const handleEmployeeCheckIn = (timestamp: Date) => {
    const emp = activeEmployee;

    if (emp.accountStatus === 'Inactive') {
      pushToast(
        'Check-in unavailable',
        'Inactive employee accounts cannot check in.',
        'warning'
      );
      return;
    }

    if (emp.accountStatus === 'On Leave') {
      pushToast(
        'Check-in unavailable',
        `${emp.name} is marked On Leave today.`,
        'warning'
      );
      return;
    }

    const eligibility = getCheckInEligibility(timestamp);
    if (!eligibility.allowed) {
      pushToast('Check-in restricted', eligibility.reason, 'warning');
      return;
    }

    const existingPunch = punchByEmployee[emp.id];
    if (existingPunch?.checkInDate) {
      return;
    }

    const formattedIn = formatIstShortTime(timestamp);
    const arrivalStatus = classifyCheckInDate(timestamp);

    setPunchByEmployee((prev) => ({
      ...prev,
      [emp.id]: { checkInDate: timestamp, checkOutDate: null },
    }));

    const todayShort = formatIstShortDate(timestamp);
    const todayDay = getIstDateParts(timestamp).weekdayLong;

    const todayHistoryId = `HIS-TODAY-${emp.id}`;
    const nextHistoryRow: EmployeeHistoryRecord = {
      id: todayHistoryId,
      employeeId: emp.id,
      date: todayShort,
      dayLabel: todayDay,
      checkIn: formattedIn,
      checkOut: null,
      workingHours: 'Pending Check-Out',
      status: 'Incomplete',
      notes: `${OFFICE_CONFIG.locationLabel} · Check-in ${arrivalStatus} (Incomplete until check-out)`,
    };

    setEmployeeHistory((prev) => [
      nextHistoryRow,
      ...prev.filter((row) => row.id !== todayHistoryId),
    ]);

    setAttendanceRecords((prev) => {
      const existing = prev.find((r) => r.employeeId === emp.id);
      if (existing) {
        return prev.map((r) =>
          r.employeeId === emp.id
            ? {
                ...r,
                checkIn: formattedIn,
                checkOut: null,
                workingHours: 'Pending Check-Out',
                status: 'Incomplete',
              }
            : r
        );
      }
      return [
        {
          id: `ATT-${Date.now()}`,
          employeeId: emp.id,
          employeeName: emp.name,
          role: emp.role,
          department: emp.department,
          checkIn: formattedIn,
          checkOut: null,
          workingHours: 'Pending Check-Out',
          status: 'Incomplete',
          location: 'mentorLive Office',
          avatarColor: emp.avatarColor,
        },
        ...prev,
      ];
    });

    pushToast(
      `Checked in at ${formattedIn} IST`,
      `Arrival: ${arrivalStatus} (${arrivalStatus === 'Present' ? 'before' : 'at/after'} 10:15 AM). Record stays Incomplete until check-out.`,
      arrivalStatus === 'Late' ? 'warning' : 'success'
    );
  };

  const handleEmployeeCheckOut = (timestamp: Date) => {
    const emp = activeEmployee;
    const currentPunch = punchByEmployee[emp.id];
    if (!currentPunch?.checkInDate || currentPunch.checkOutDate) return;

    const checkInStr = formatIstShortTime(currentPunch.checkInDate);
    const checkOutStr = formatIstShortTime(timestamp);
    const arrivalStatus = classifyCheckInDate(currentPunch.checkInDate);
    const netMinutes = calculateNetWorkingMinutes(checkInStr, checkOutStr);
    const workedLabel = formatMinutesLabel(netMinutes);

    setPunchByEmployee((prev) => ({
      ...prev,
      [emp.id]: {
        checkInDate: currentPunch.checkInDate,
        checkOutDate: timestamp,
      },
    }));

    const todayHistoryId = `HIS-TODAY-${emp.id}`;
    setEmployeeHistory((prev) =>
      prev.map((row) =>
        row.id === todayHistoryId
          ? {
              ...row,
              checkOut: checkOutStr,
              workingHours: workedLabel,
              status: arrivalStatus,
              notes: `${OFFICE_CONFIG.locationLabel} · Lunch 1 PM–2 PM excluded`,
            }
          : row
      )
    );

    setAttendanceRecords((prev) =>
      prev.map((r) =>
        r.employeeId === emp.id
          ? {
              ...r,
              checkIn: checkInStr,
              checkOut: checkOutStr,
              workingHours: workedLabel,
              status: arrivalStatus,
            }
          : r
      )
    );

    pushToast(
      `Checked out at ${checkOutStr} IST`,
      `Logged ${workedLabel} net working hours · Final status: ${arrivalStatus}.`,
      'info'
    );
  };

  const handleResetTodayPunch = () => {
    const emp = activeEmployee;
    const todayHistoryId = `HIS-TODAY-${emp.id}`;

    setPunchByEmployee((prev) => ({
      ...prev,
      [emp.id]: { checkInDate: null, checkOutDate: null },
    }));
    setEmployeeHistory((prev) => prev.filter((row) => row.id !== todayHistoryId));
    setAttendanceRecords((prev) =>
      prev.map((r) =>
        r.employeeId === emp.id
          ? {
              ...r,
              checkIn: null,
              checkOut: null,
              workingHours: '00h 00m',
              status: emp.accountStatus === 'On Leave' ? 'Leave' : 'Absent',
            }
          : r
      )
    );
    pushToast('Demo punch reset', 'Ready to test check-in and check-out again.', 'info');
  };

  const handleAddEmployee = (newEmployee: Employee) => {
    setEmployees((prev) => [newEmployee, ...prev]);

    if (!isSundayInIst(new Date()) && newEmployee.accountStatus !== 'Inactive') {
      const logEntry: TodayAttendanceRecord = {
        id: `ATT-${Date.now()}`,
        employeeId: newEmployee.id,
        employeeName: newEmployee.name,
        role: newEmployee.role,
        department: newEmployee.department,
        checkIn: null,
        checkOut: null,
        workingHours: '00h 00m',
        status: newEmployee.accountStatus === 'On Leave' ? 'Leave' : 'Absent',
        location: 'mentorLive Office',
        avatarColor: newEmployee.avatarColor,
      };
      setAttendanceRecords((prev) => [logEntry, ...prev]);
    }

    pushToast(
      'Employee added',
      `${newEmployee.name} (${newEmployee.id}) added to ${newEmployee.department}.`
    );
  };

  const handleUpdateEmployeeStatus = (
    employeeId: string,
    nextStatus: AccountStatus
  ) => {
    const targetEmp = employees.find((emp) => emp.id === employeeId);
    setEmployees((prev) =>
      prev.map((emp) =>
        emp.id === employeeId ? { ...emp, accountStatus: nextStatus } : emp
      )
    );

    if (!isSundayInIst(new Date()) && targetEmp) {
      if (nextStatus === 'Inactive') {
        setAttendanceRecords((prev) =>
          prev.filter((row) => row.employeeId !== employeeId)
        );
        setPunchByEmployee((prev) => ({
          ...prev,
          [employeeId]: { checkInDate: null, checkOutDate: null },
        }));
      } else {
        setAttendanceRecords((prev) => {
          const existing = prev.find((row) => row.employeeId === employeeId);
          if (existing) {
            if (nextStatus === 'On Leave' && !existing.checkIn) {
              return prev.map((row) =>
                row.employeeId === employeeId
                  ? {
                      ...row,
                      status: 'Leave',
                      workingHours: '00h 00m',
                    }
                  : row
              );
            }
            if (nextStatus === 'Active' && existing.status === 'Leave' && !existing.checkIn) {
              return prev.map((row) =>
                row.employeeId === employeeId
                  ? {
                      ...row,
                      status: 'Absent',
                      workingHours: '00h 00m',
                    }
                  : row
              );
            }
            return prev;
          }

          return [
            {
              id: `ATT-${Date.now()}`,
              employeeId: targetEmp.id,
              employeeName: targetEmp.name,
              role: targetEmp.role,
              department: targetEmp.department,
              checkIn: null,
              checkOut: null,
              workingHours: '00h 00m',
              status: nextStatus === 'On Leave' ? 'Leave' : 'Absent',
              location: 'mentorLive Office',
              avatarColor: targetEmp.avatarColor,
            },
            ...prev,
          ];
        });
      }
    }

    pushToast(
      'Account status updated',
      `${employeeId} is now marked as ${nextStatus}.`,
      'info'
    );
  };

  const handleApplyCorrection = (payload: ManualCorrectionPayload) => {
    const target = attendanceRecords.find((r) => r.id === payload.recordId);
    if (!target) return;

    const now = new Date();

    setAttendanceRecords((prev) =>
      prev.map((row) =>
        row.id === payload.recordId
          ? {
              ...row,
              checkIn: payload.newCheckIn,
              checkOut: payload.newCheckOut,
              workingHours: payload.newWorkingHours,
              status: payload.newStatus,
            }
          : row
      )
    );

    setPunchByEmployee((prev) => ({
      ...prev,
      [target.employeeId]: {
        checkInDate: createIstDateAtTime(now, payload.newCheckIn),
        checkOutDate: createIstDateAtTime(now, payload.newCheckOut),
      },
    }));

    const todayHistoryId = `HIS-TODAY-${target.employeeId}`;
    const todayShort = formatIstShortDate(now);
    const todayDay = getIstDateParts(now).weekdayLong;

    const syncedHistoryRow: EmployeeHistoryRecord = {
      id: todayHistoryId,
      employeeId: target.employeeId,
      date: todayShort,
      dayLabel: todayDay,
      checkIn: payload.newCheckIn,
      checkOut: payload.newCheckOut,
      workingHours: payload.newWorkingHours,
      status: payload.newStatus,
      notes: `Admin correction by ${SINGLE_ADMIN.name}: ${payload.reason}`,
    };

    setEmployeeHistory((prev) => [
      syncedHistoryRow,
      ...prev.filter((row) => row.id !== todayHistoryId),
    ]);

    const auditEntry: AttendanceAuditEntry = {
      id: `AUD-${Date.now()}`,
      timestampIst: `${todayShort} · ${formatIstShortTime(now)} IST`,
      adminName: SINGLE_ADMIN.name,
      adminEmail: SINGLE_ADMIN.email,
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

  const handleUpdateLeaveStatus = (requestId: string, nextStatus: LeaveStatus) => {
    const targetRequest = leaveRequests.find((req) => req.id === requestId);
    const now = new Date();
    const todayLabel = formatIstShortDate(now);

    setLeaveRequests((prev) =>
      prev.map((req) =>
        req.id === requestId ? { ...req, status: nextStatus } : req
      )
    );

    if (
      nextStatus === 'Approved' &&
      targetRequest &&
      !isSundayInIst(now) &&
      targetRequest.startDate === todayLabel
    ) {
      setAttendanceRecords((prev) =>
        prev.map((row) =>
          row.employeeId === targetRequest.employeeId && !row.checkIn
            ? {
                ...row,
                status: 'Leave',
                workingHours: '00h 00m',
              }
            : row
        )
      );
      setEmployees((prev) =>
        prev.map((emp) =>
          emp.id === targetRequest.employeeId
            ? { ...emp, accountStatus: 'On Leave' }
            : emp
        )
      );
    }

    pushToast(
      `Leave request ${nextStatus.toLowerCase()}`,
      `Request ${requestId} has been ${nextStatus.toLowerCase()}.`,
      nextStatus === 'Declined' ? 'warning' : 'success'
    );
  };

  const handleSaveSettings = (nextSettings: AttendanceSettings) => {
    setSettings(nextSettings);
    pushToast(
      'Settings saved',
      'mentorLive Office schedule, summary recipient, and IP preferences updated.'
    );
  };

  return (
    <>
      {isRecoveryMode || !isSignedIn ? (
        <LoginPage
          onLogin={handleLogin}
          onNotify={(title, desc) => pushToast(title, desc, 'info')}
          isRecoveryMode={isRecoveryMode}
          recoveryError={recoveryError}
          passwordResetNotice={passwordResetNotice}
          onClearRecoveryError={() => setRecoveryError(null)}
          onClearPasswordResetNotice={() => setPasswordResetNotice(null)}
          onRecoveryComplete={handleRecoveryComplete}
          onCancelRecovery={() => {
            void handleCancelRecovery();
          }}
        />
      ) : role === 'employee' ? (
        <EmployeeLayout employee={activeEmployee} onLogout={handleLogout}>
          <EmployeeDashboard
            employee={activeEmployee}
            history={employeeHistory}
            checkInDate={activePunch.checkInDate}
            checkOutDate={activePunch.checkOutDate}
            todayLogStatus={
              attendanceRecords.find((r) => r.employeeId === activeEmployee.id)?.status
            }
            onCheckIn={handleEmployeeCheckIn}
            onCheckOut={handleEmployeeCheckOut}
            onResetTodayPunch={handleResetTodayPunch}
          />
        </EmployeeLayout>
      ) : (
        <AdminLayout
          activeSection={adminSection}
          onNavigate={setAdminSection}
          pendingLeavesCount={pendingLeavesCount}
          onLogout={handleLogout}
        >
          {adminSection === 'overview' && (
            <AdminDashboard
              employees={employees}
              attendanceRecords={attendanceRecords}
              auditHistory={auditHistory}
              pendingLeavesCount={pendingLeavesCount}
              dailySummaryRecipient={settings.dailySummaryRecipient}
              dailySummaryTimeIst={settings.dailySummaryTimeIst}
              onNavigate={setAdminSection}
              onApplyCorrection={handleApplyCorrection}
            />
          )}
          {adminSection === 'employees' && (
            <EmployeeManagementPage
              employees={employees}
              onAddEmployee={handleAddEmployee}
              onUpdateStatus={handleUpdateEmployeeStatus}
            />
          )}
          {adminSection === 'reports' && (
            <AttendanceReportsPage
              employees={employees}
              attendanceRecords={attendanceRecords}
              dailySummaryRecipient={settings.dailySummaryRecipient}
              dailySummaryTimeIst={settings.dailySummaryTimeIst}
              onNotify={(title, desc) => pushToast(title, desc, 'info')}
            />
          )}
          {adminSection === 'leaves' && (
            <LeaveManagementPage
              leaveRequests={leaveRequests}
              onUpdateLeaveStatus={handleUpdateLeaveStatus}
            />
          )}
          {adminSection === 'settings' && (
            <SettingsPage
              settings={settings}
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
