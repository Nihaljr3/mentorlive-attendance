import React, { useEffect, useMemo, useState } from 'react';
import {
  LogIn,
  LogOut as LogOutIcon,
  Clock,
  Calendar,
  Building2,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Timer,
  Filter,
  Coffee,
  CalendarOff,
  Loader2,
  RefreshCw,
  WifiOff,
  X,
  FileText,
  AlertTriangle,
  Send,
  ShieldCheck,
  Info,
  CalendarPlus,
  CalendarCheck2,
  ExternalLink,
  Ban,
} from 'lucide-react';
import type {
  AttendanceSettings,
  AttendanceStatus,
  CompanyHoliday,
  Employee,
  EmployeeHistoryRecord,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  RegularizationRequest,
  RegularizationType,
  SubmitLeavePayload,
} from '../types/attendance';
import { OFFICE_CONFIG } from '../data/mockData';
import {
  NET_TARGET_MINUTES,
  POLICY_2_EFFECTIVE_DATE,
  POLICY_2_REQUIRED_ELAPSED_HOURS,
  calculateLiveNetWorkingSeconds,
  calculateMinimumCheckoutDate,
  calculateNetWorkingMinutes,
  calculateWorkingDays,
  classifyCheckInDate,
  formatIstClockTime,
  formatIstIsoDate,
  formatIstLongDate,
  formatIstMonthYear,
  formatIstShortTime,
  formatMinutesLabel,
  formatSecondsLabel,
  getIstMinutesFromDate,
  getPolicyAwareCheckInEligibility,
  isDateRangeOverlapping,
  isEarlyCheckoutDate,
  isPolicy2Active,
} from '../utils/attendanceUtils';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StatCard } from '../components/ui/StatCard';
import { Modal } from '../components/ui/Modal';

export interface AttendanceActionFeedback {
  type: 'success' | 'error';
  message: string;
}

interface EmployeeDashboardProps {
  employee: Employee;
  history: EmployeeHistoryRecord[];
  todayAttendanceId: string | null;
  checkInDate: Date | null;
  checkOutDate: Date | null;
  todayLogStatus?: AttendanceStatus;
  isLoadingAttendance: boolean;
  attendanceError: string | null;
  isCheckingIn: boolean;
  isCheckingOut: boolean;
  isOnline?: boolean;
  actionFeedback: AttendanceActionFeedback | null;
  regularizations?: RegularizationRequest[];
  settings?: AttendanceSettings;
  isSubmittingRegularization?: boolean;
  leaveRequests?: LeaveRequest[];
  companyHolidays?: CompanyHoliday[];
  isSubmittingLeave?: boolean;
  isCancellingLeave?: boolean;
  onCheckIn: (reason?: string) => Promise<void>;
  onCheckOut: (reason?: string) => Promise<void>;
  onSubmitRegularization?: (payload: {
    attendance_id: string;
    regularization_type: RegularizationType;
    reason: string;
    proposed_checkout_at?: string | null;
  }) => Promise<boolean>;
  onSubmitLeave?: (payload: SubmitLeavePayload) => Promise<boolean>;
  onCancelLeave?: (requestId: string) => Promise<boolean>;
  onRefreshAttendance: () => Promise<void>;
  onRefreshLeaves?: () => Promise<void>;
  onDismissActionFeedback: () => void;
}

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({
  employee,
  history,
  todayAttendanceId,
  checkInDate,
  checkOutDate,
  todayLogStatus,
  isLoadingAttendance,
  attendanceError,
  isCheckingIn,
  isCheckingOut,
  isOnline,
  actionFeedback,
  regularizations = [],
  settings,
  isSubmittingRegularization = false,
  leaveRequests = [],
  companyHolidays = [],
  isSubmittingLeave = false,
  isCancellingLeave = false,
  onCheckIn,
  onCheckOut,
  onSubmitRegularization,
  onSubmitLeave,
  onCancelLeave,
  onRefreshAttendance,
  onRefreshLeaves,
  onDismissActionFeedback,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [historyFilter, setHistoryFilter] = useState<'All' | AttendanceStatus>('All');

  // Regularization modal state
  const [isRegModalOpen, setIsRegModalOpen] = useState(false);
  const [regType, setRegType] = useState<RegularizationType>('late_check_in');
  const [regReason, setRegReason] = useState('');
  const [regProposedCheckout, setRegProposedCheckout] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  // Early check-out modal state
  const [isEarlyCheckoutModalOpen, setIsEarlyCheckoutModalOpen] = useState(false);
  const [earlyCheckoutReason, setEarlyCheckoutReason] = useState('');
  const [earlyCheckoutError, setEarlyCheckoutError] = useState<string | null>(null);

  // Leave Management State
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveType>('Casual Leave');
  const [leaveStartDate, setLeaveStartDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveDocumentUrl, setLeaveDocumentUrl] = useState('');
  const [leaveFormError, setLeaveFormError] = useState<string | null>(null);

  // Leave Cancellation Modal State
  const [cancellingLeaveRequest, setCancellingLeaveRequest] = useState<LeaveRequest | null>(null);
  const [cancelLeaveError, setCancelLeaveError] = useState<string | null>(null);

  // Leave Filter State
  const [leaveFilter, setLeaveFilter] = useState<'All' | LeaveStatus>('All');

  const effectiveIsOnline =
    isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const policyEffectiveDate = settings?.policyEffectiveDate || POLICY_2_EFFECTIVE_DATE;
  const isPolicy2 = useMemo(
    () => isPolicy2Active(now, policyEffectiveDate),
    [now, policyEffectiveDate]
  );
  const requiredElapsedHours = settings?.requiredElapsedHours ?? POLICY_2_REQUIRED_ELAPSED_HOURS;

  const greeting = useMemo(() => {
    const minutes = getIstMinutesFromDate(now);
    const hour = Math.floor(minutes / 60);
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, [now]);

  const fullDateLabel = useMemo(() => formatIstLongDate(now), [now]);
  const todayIsoDate = useMemo(() => formatIstIsoDate(now), [now]);
  const currentMonthPrefix = useMemo(() => todayIsoDate.slice(0, 7), [todayIsoDate]);

  const checkInEligibility = useMemo(
    () =>
      getPolicyAwareCheckInEligibility(
        now,
        policyEffectiveDate,
        settings?.earliestCheckIn
          ? Number(settings.earliestCheckIn.split(':')[0]) * 60 +
              Number(settings.earliestCheckIn.split(':')[1])
          : undefined,
        settings?.normalCheckInDeadline
          ? Number(settings.normalCheckInDeadline.split(':')[0]) * 60 +
              Number(settings.normalCheckInDeadline.split(':')[1])
          : undefined
      ),
    [now, policyEffectiveDate, settings]
  );

  const isOnLeaveToday =
    employee.accountStatus === 'On Leave' || todayLogStatus === 'Leave';

  const accountRestrictionReason =
    employee.accountStatus === 'Inactive'
      ? 'Inactive employee account cannot check in.'
      : isOnLeaveToday
        ? 'Account is marked On Leave today.'
        : null;

  const isPunchBusy = isLoadingAttendance || isCheckingIn || isCheckingOut;

  const canCheckIn =
    effectiveIsOnline &&
    !isPunchBusy &&
    !checkInDate &&
    !accountRestrictionReason &&
    checkInEligibility.allowed;

  const canCheckOut =
    effectiveIsOnline &&
    !isPunchBusy && Boolean(checkInDate) && !checkOutDate;

  // Strict employee isolation: only records belonging to the logged-in employee
  const ownHistory = useMemo(
    () => history.filter((row) => row.employeeId === employee.id),
    [history, employee.id]
  );

  // Policy 2.0 Minimum Checkout Time (CheckIn + 7 Hours)
  const minCheckoutDate = useMemo(() => {
    if (!checkInDate) return null;
    return calculateMinimumCheckoutDate(checkInDate, requiredElapsedHours);
  }, [checkInDate, requiredElapsedHours]);

  const minCheckoutTimeLabel = useMemo(() => {
    if (!minCheckoutDate) return '-- : --';
    return formatIstShortTime(minCheckoutDate);
  }, [minCheckoutDate]);

  // Total elapsed seconds from check-in to (checkOutDate or now)
  const liveElapsedSeconds = useMemo(() => {
    if (!checkInDate) return 0;
    const end = checkOutDate ?? now;
    return Math.max(0, Math.floor((end.getTime() - checkInDate.getTime()) / 1000));
  }, [checkInDate, checkOutDate, now]);

  // Is current time / checkout time early under Policy 2.0?
  const isCurrentlyEarly = useMemo(() => {
    if (!checkInDate || !isPolicy2) return false;
    const end = checkOutDate ?? now;
    return isEarlyCheckoutDate(checkInDate, end, requiredElapsedHours);
  }, [checkInDate, checkOutDate, now, isPolicy2, requiredElapsedHours]);

  // Net working seconds
  const liveNetSeconds = useMemo(() => {
    if (!checkInDate) return 0;
    const endPoint = checkOutDate ?? now;
    return calculateLiveNetWorkingSeconds(checkInDate, endPoint);
  }, [checkInDate, checkOutDate, now]);

  const completedNetMinutes = useMemo(() => {
    if (!checkInDate || !checkOutDate) return null;
    return Math.max(
      0,
      Math.floor(calculateLiveNetWorkingSeconds(checkInDate, checkOutDate) / 60)
    );
  }, [checkInDate, checkOutDate]);

  // Target seconds for progress bar: 7 hours elapsed (25,200s) under Policy 2.0, or 5 hours net (18,000s) legacy
  const targetSeconds = isPolicy2
    ? requiredElapsedHours * 3600
    : NET_TARGET_MINUTES * 60;

  const shiftProgressPct = useMemo(() => {
    if (!checkInDate) return 0;
    const effectiveSecs = isPolicy2
      ? liveElapsedSeconds
      : completedNetMinutes !== null
        ? completedNetMinutes * 60
        : liveNetSeconds;
    return Math.min(100, Math.round((effectiveSecs / targetSeconds) * 100));
  }, [
    checkInDate,
    isPolicy2,
    liveElapsedSeconds,
    completedNetMinutes,
    liveNetSeconds,
    targetSeconds,
  ]);

  const todayCheckInClassification = useMemo(() => {
    if (!checkInDate) return null;
    return classifyCheckInDate(checkInDate);
  }, [checkInDate]);

  const isLateArrival = todayCheckInClassification === 'Late';

  // Today's regularizations
  const todayLateReg = useMemo(() => {
    if (!todayAttendanceId && !checkInDate) return undefined;
    return regularizations.find(
      (r) =>
        (todayAttendanceId && r.attendance_id === todayAttendanceId) ||
        (r.regularization_type === 'late_check_in' && r.created_at.startsWith(todayIsoDate))
    );
  }, [regularizations, todayAttendanceId, checkInDate, todayIsoDate]);

  const todayEarlyReg = useMemo(() => {
    if (!todayAttendanceId && !checkInDate) return undefined;
    return regularizations.find(
      (r) =>
        (todayAttendanceId && r.attendance_id === todayAttendanceId) ||
        (r.regularization_type === 'early_departure' && r.created_at.startsWith(todayIsoDate))
    );
  }, [regularizations, todayAttendanceId, checkInDate, todayIsoDate]);

  const todayBadgeStatus: AttendanceStatus | 'Inactive' | 'Not Checked In' =
    employee.accountStatus === 'Inactive'
      ? 'Inactive'
      : isOnLeaveToday && !checkInDate
        ? 'Leave'
        : !checkInDate
          ? 'Not Checked In'
          : todayLogStatus
            ? todayLogStatus
            : !checkOutDate
              ? 'Incomplete'
              : (todayCheckInClassification ?? 'Present');

  // Monthly summary
  const monthlySummary = useMemo(() => {
    const monthRows = ownHistory.filter((row) =>
      row.attendanceDate ? row.attendanceDate.startsWith(currentMonthPrefix) : true
    );

    const presentCount = monthRows.filter((r) => r.status === 'Present').length;
    const lateCount = monthRows.filter((r) => r.status === 'Late').length;
    const halfDayCount = monthRows.filter((r) => r.status === 'Half Day').length;
    const leaveCount = monthRows.filter((r) => r.status === 'Leave').length;
    const absentCount = monthRows.filter((r) => r.status === 'Absent').length;
    const incompleteCount = monthRows.filter((r) => r.status === 'Incomplete').length;

    const totalHistoricalMinutes = monthRows.reduce((sum, row) => {
      if (
        (todayAttendanceId && row.id === todayAttendanceId) ||
        row.attendanceDate === todayIsoDate
      ) {
        return sum;
      }
      return sum + calculateNetWorkingMinutes(row.checkIn, row.checkOut);
    }, 0);

    const todayMinutes = checkInDate
      ? completedNetMinutes ?? Math.floor(liveNetSeconds / 60)
      : 0;

    const totalNetMinutes = totalHistoricalMinutes + todayMinutes;
    const trackedCount =
      presentCount + lateCount + halfDayCount + leaveCount + absentCount + incompleteCount;
    const attendanceRate =
      trackedCount > 0
        ? Math.round(((presentCount + lateCount + halfDayCount) / trackedCount) * 100)
        : 0;

    return {
      presentCount,
      lateCount,
      halfDayCount,
      leaveCount,
      absentCount,
      totalNetHoursLabel: formatMinutesLabel(totalNetMinutes),
      attendanceRate,
    };
  }, [
    ownHistory,
    currentMonthPrefix,
    todayAttendanceId,
    todayIsoDate,
    checkInDate,
    completedNetMinutes,
    liveNetSeconds,
  ]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'All') return ownHistory;
    return ownHistory.filter((item) => item.status === historyFilter);
  }, [ownHistory, historyFilter]);

  // Handle Checkout Click
  const handleCheckOutClick = () => {
    if (!checkInDate) return;

    // Under Policy 2.0, if checking out before minimum checkout time, prompt for early departure regularization
    if (isPolicy2 && isCurrentlyEarly) {
      setEarlyCheckoutReason('');
      setEarlyCheckoutError(null);
      setIsEarlyCheckoutModalOpen(true);
      return;
    }

    void onCheckOut();
  };

  // Confirm Early Checkout with regularization reason
  const handleConfirmEarlyCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = earlyCheckoutReason.trim();
    if (trimmed.length < 4) {
      setEarlyCheckoutError('Please provide a reason of at least 4 characters.');
      return;
    }

    setIsEarlyCheckoutModalOpen(false);
    await onCheckOut(trimmed);
  };

  // Open Regularization Modal
  const handleOpenRegModal = (type: RegularizationType = 'late_check_in') => {
    setRegType(type);
    setRegReason('');
    setRegProposedCheckout(formatIstShortTime(now));
    setRegError(null);
    setIsRegModalOpen(true);
  };

  // Submit Regularization Form
  const handleSubmitRegForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!todayAttendanceId) {
      setRegError('No active attendance record found for today.');
      return;
    }

    const trimmed = regReason.trim();
    if (trimmed.length < 4) {
      setRegError('Reason must be at least 4 characters long.');
      return;
    }

    if (!onSubmitRegularization) {
      setRegError('Regularization service is not available.');
      return;
    }

    setRegError(null);
    const success = await onSubmitRegularization({
      attendance_id: todayAttendanceId,
      regularization_type: regType,
      reason: trimmed,
      proposed_checkout_at:
        regType === 'early_departure' && regProposedCheckout
          ? `${todayIsoDate}T${regProposedCheckout}:00+05:30`
          : null,
    });

    if (success) {
      setIsRegModalOpen(false);
    }
  };

  // Calculated working days for leave application form
  const calculatedLeaveWorkingDays = useMemo(() => {
    if (!leaveStartDate || !leaveEndDate) return 0;
    if (leaveEndDate < leaveStartDate) return 0;
    return calculateWorkingDays(
      leaveStartDate,
      leaveEndDate,
      companyHolidays,
      settings?.weeklyHoliday ?? 0
    );
  }, [leaveStartDate, leaveEndDate, companyHolidays, settings?.weeklyHoliday]);

  // Overlap check for leave application form
  const conflictingLeave = useMemo(() => {
    if (!leaveStartDate || !leaveEndDate || leaveEndDate < leaveStartDate) return null;
    return (
      leaveRequests.find((req) => {
        if (req.status !== 'Pending' && req.status !== 'Approved') return false;
        return isDateRangeOverlapping(leaveStartDate, leaveEndDate, req.startDate, req.endDate);
      }) ?? null
    );
  }, [leaveStartDate, leaveEndDate, leaveRequests]);

  // Filtered leave requests for display
  const filteredLeaveRequests = useMemo(() => {
    if (leaveFilter === 'All') return leaveRequests;
    return leaveRequests.filter((req) => req.status === leaveFilter);
  }, [leaveRequests, leaveFilter]);

  // Open Leave Application Modal
  const handleOpenLeaveModal = () => {
    setLeaveType('Casual Leave');
    setLeaveStartDate('');
    setLeaveEndDate('');
    setLeaveReason('');
    setLeaveDocumentUrl('');
    setLeaveFormError(null);
    setIsLeaveModalOpen(true);
  };

  // Submit Leave Application
  const handleSubmitLeaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveStartDate || !leaveEndDate) {
      setLeaveFormError('Please select both a start date and an end date.');
      return;
    }
    if (leaveEndDate < leaveStartDate) {
      setLeaveFormError('End date cannot be earlier than start date.');
      return;
    }
    if (calculatedLeaveWorkingDays === 0) {
      setLeaveFormError(
        'Selected date range contains 0 working days (all dates fall on weekly holidays or company holidays).'
      );
      return;
    }
    if (conflictingLeave) {
      setLeaveFormError(
        `Overlapping leave detected: you already have a ${conflictingLeave.status} leave request for ${conflictingLeave.startDate} to ${conflictingLeave.endDate}.`
      );
      return;
    }
    const trimmed = leaveReason.trim();
    if (trimmed.length < 4) {
      setLeaveFormError('Please provide a reason of at least 4 characters.');
      return;
    }
    if (!onSubmitLeave) {
      setLeaveFormError('Leave submission service is not available.');
      return;
    }

    setLeaveFormError(null);
    const success = await onSubmitLeave({
      leave_type: leaveType,
      start_date: leaveStartDate,
      end_date: leaveEndDate,
      reason: trimmed,
      working_days: calculatedLeaveWorkingDays,
      document_url: leaveDocumentUrl.trim() || undefined,
    });

    if (success) {
      setIsLeaveModalOpen(false);
    }
  };

  // Confirm Leave Cancellation
  const handleConfirmCancelLeave = async () => {
    if (!cancellingLeaveRequest) return;
    if (!onCancelLeave) {
      setCancelLeaveError('Leave cancellation service is not available.');
      return;
    }

    setCancelLeaveError(null);
    const success = await onCancelLeave(cancellingLeaveRequest.id);
    if (success) {
      setCancellingLeaveRequest(null);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Welcome Banner + Live Clock Hero */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Welcome & Punch Controls */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-card flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-800">
                  <span>{employee.department}</span>
                  <span className="text-navy-300">•</span>
                  <span>{employee.id}</span>
                </span>
                {isPolicy2 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 border border-violet-100">
                    <ShieldCheck className="h-3 w-3" />
                    <span>Policy 2.0 Active</span>
                  </span>
                )}
              </div>
              <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-navy-950">
                {greeting}, {employee.name.split(' ')[0]}!
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {employee.role} · Viewing your personal attendance records only
              </p>
            </div>

            <div className="flex items-center gap-2 self-start flex-wrap">
              <button
                type="button"
                onClick={handleOpenLeaveModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#54258B]/20 bg-[#54258B]/5 px-3 py-1.5 text-xs font-semibold text-[#54258B] hover:bg-[#54258B]/10 active:scale-95 transition-all cursor-pointer"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Apply for Leave</span>
              </button>
              <StatusBadge status={todayBadgeStatus} size="md" />
            </div>
          </div>

          {/* Office Schedule & Location Info Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-navy-800">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Location</p>
                <p className="font-semibold text-navy-950">
                  {OFFICE_CONFIG.locationLabel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-violet-600">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Office Shift</p>
                <p className="font-semibold text-navy-950">
                  {isPolicy2
                    ? '08:30–10:00 AM (7h Elapsed)'
                    : `${OFFICE_CONFIG.officeTimeShort} (5h Net)`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-amber-600">
                <Coffee className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">Lunch Break</p>
                <p className="font-semibold text-navy-950">
                  {isPolicy2 ? '60 Mins (Included in 7h)' : OFFICE_CONFIG.lunchBreakShort}
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons: Check-in & Check-out */}
          <div className="space-y-3">
            {isOnLeaveToday && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/90 p-4 text-blue-900"
              >
                <CalendarCheck2 className="h-5 w-5 shrink-0 text-blue-600 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-blue-950">
                    Approved Leave Today
                  </p>
                  <p className="mt-0.5 text-xs text-blue-800">
                    You have an approved leave for today. Shift attendance check-in is disabled.
                  </p>
                </div>
              </div>
            )}

            {!effectiveIsOnline && (
              <div
                role="alert"
                className="flex items-center gap-2.5 rounded-xl border border-[#FF6B62]/30 bg-rose-50/90 px-3.5 py-2.5 text-xs font-medium text-rose-900"
              >
                <WifiOff className="h-4 w-4 shrink-0 text-[#FF6B62]" />
                <span>Internet connection required to record verified attendance.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void onCheckIn()}
                disabled={!canCheckIn}
                title={
                  !effectiveIsOnline
                    ? 'Internet connection required to record verified attendance'
                    : undefined
                }
                className={`flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-sm font-semibold select-none touch-manipulation transition-all ${
                  canCheckIn
                    ? 'bg-[#54258B] text-white shadow-sm shadow-violet-200 hover:bg-[#291448] active:scale-[0.98] cursor-pointer'
                    : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                }`}
              >
                {isCheckingIn ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                <span>
                  {isCheckingIn
                    ? 'Checking In...'
                    : checkInDate
                      ? `Checked In (${formatIstShortTime(checkInDate)})`
                      : checkInEligibility.code === 'SUNDAY'
                        ? 'Check-In Disabled (Sunday)'
                        : 'Check In Now'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCheckOutClick}
                disabled={!canCheckOut}
                title={
                  !effectiveIsOnline
                    ? 'Internet connection required to record verified attendance'
                    : undefined
                }
                className={`flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-sm font-semibold select-none touch-manipulation transition-all ${
                  canCheckOut
                    ? 'bg-navy-950 text-white shadow-sm hover:bg-navy-900 active:scale-[0.98] cursor-pointer'
                    : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                }`}
              >
                {isCheckingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOutIcon className="h-4 w-4" />
                )}
                <span>
                  {isCheckingOut
                    ? 'Checking Out...'
                    : checkOutDate
                      ? `Checked Out (${formatIstShortTime(checkOutDate)})`
                      : isCurrentlyEarly
                        ? 'Check Out (Early Departure)'
                        : 'Check Out'}
                </span>
              </button>
            </div>

            {isLoadingAttendance && (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#54258B]" />
                <span>Syncing today&apos;s attendance status from Supabase...</span>
              </div>
            )}

            {actionFeedback && (
              <div
                role={actionFeedback.type === 'error' ? 'alert' : 'status'}
                className={`flex items-start justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                  actionFeedback.type === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                <div className="flex items-start gap-2">
                  {actionFeedback.type === 'error' ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  )}
                  <p className="font-medium leading-relaxed">{actionFeedback.message}</p>
                </div>
                <button
                  type="button"
                  onClick={onDismissActionFeedback}
                  aria-label="Dismiss notification"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1 opacity-70 hover:opacity-100 touch-manipulation"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Late Arrival Regularization Banner */}
            {checkInDate && isLateArrival && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-amber-900">
                        Late Arrival Detected (Check-in after 10:00 AM IST)
                      </p>
                      <p className="mt-0.5 text-xs text-amber-800">
                        {todayLateReg
                          ? `Regularization status: ${todayLateReg.status.toUpperCase()}`
                          : 'Company policy requires regularizing late arrivals for admin approval.'}
                      </p>
                      {todayLateReg?.review_note && (
                        <p className="mt-1 text-xs font-semibold text-amber-900 bg-amber-100 rounded px-2 py-0.5 inline-block">
                          Admin Note: {todayLateReg.review_note}
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    {!todayLateReg ? (
                      <button
                        type="button"
                        onClick={() => handleOpenRegModal('late_check_in')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-700 active:scale-95"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Submit Regularization</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-amber-900">Status:</span>
                        <StatusBadge
                          status={
                            todayLateReg.status === 'approved'
                              ? 'Approved'
                              : todayLateReg.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending'
                          }
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Early Departure Regularization Banner */}
            {checkInDate && todayEarlyReg && (
              <div className="rounded-xl border border-sky-200 bg-sky-50/90 p-4 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Info className="h-5 w-5 shrink-0 text-sky-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-sky-900">
                        Early Departure Regularization
                      </p>
                      <p className="mt-0.5 text-xs text-sky-800">
                        Status: <span className="font-semibold">{todayEarlyReg.status.toUpperCase()}</span> · Reason: {todayEarlyReg.reason}
                      </p>
                      {todayEarlyReg.review_note && (
                        <p className="mt-1 text-xs font-semibold text-sky-950 bg-sky-100 rounded px-2 py-0.5 inline-block">
                          Admin Note: {todayEarlyReg.review_note}
                        </p>
                      )}
                    </div>
                  </div>
                  <StatusBadge
                    status={
                      todayEarlyReg.status === 'approved'
                        ? 'Approved'
                        : todayEarlyReg.status === 'rejected'
                          ? 'Rejected'
                          : 'Pending'
                    }
                  />
                </div>
              </div>
            )}

            {!isLoadingAttendance &&
              !checkInDate &&
              (accountRestrictionReason || !checkInEligibility.allowed) && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs font-medium text-amber-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{accountRestrictionReason ?? checkInEligibility.reason}</span>
                </div>
              )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Policy:{' '}
                {isPolicy2 ? (
                  <>
                    Check-in <span className="font-semibold text-navy-900">08:30–10:00 AM IST</span> · Required Elapsed Shift:{' '}
                    <span className="font-semibold text-navy-900">7.0 hours</span> (incl. 1h lunch) · Late arrivals &amp; early departures require regularization.
                  </>
                ) : (
                  <>
                    Check-in <span className="font-semibold text-navy-900">10:00 AM–4:00 PM IST</span> · Before{' '}
                    <span className="font-semibold text-navy-900">10:15 AM</span> = Present · At/after{' '}
                    <span className="font-semibold text-navy-900">10:15 AM</span> = Late
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Live Clock + Today's Status & Net Working Hours Panel */}
        <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-[#291448] p-5 sm:p-7 text-white shadow-card flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
                <Calendar className="h-3.5 w-3.5" />
                {fullDateLabel}
              </p>
              <p className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-white">
                {formatIstClockTime(now)}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                {OFFICE_CONFIG.timezone} · {OFFICE_CONFIG.locationLabel}
              </p>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
              <Clock className="h-5 w-5 text-violet-300" />
            </div>
          </div>

          {/* Today's Status & Minimum Check-Out Breakdown */}
          <div className="rounded-xl border border-white/10 bg-white/[0.06] p-4 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center sm:text-left">
              <div>
                <p className="text-[11px] font-medium text-slate-300">Check In</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-white">
                  {checkInDate ? formatIstShortTime(checkInDate) : '-- : --'}
                </p>
                {todayCheckInClassification && (
                  <p className="mt-0.5 text-[10px] font-semibold text-violet-300">
                    {todayCheckInClassification}
                  </p>
                )}
              </div>

              <div>
                <p className="text-[11px] font-medium text-slate-300">
                  {isPolicy2 ? 'Min Check-Out' : 'Check Out'}
                </p>
                <p className="mt-1 text-sm font-bold tabular-nums text-white">
                  {checkOutDate
                    ? formatIstShortTime(checkOutDate)
                    : isPolicy2
                      ? minCheckoutTimeLabel
                      : '-- : --'}
                </p>
                {isPolicy2 && checkInDate && !checkOutDate && (
                  <p className="mt-0.5 text-[10px] text-slate-400">7h elapsed</p>
                )}
              </div>

              <div>
                <p className="text-[11px] font-medium text-slate-300">
                  {isPolicy2 ? 'Elapsed Time' : 'Net Hours'}
                </p>
                <p className="mt-1 text-sm font-bold tabular-nums text-violet-300">
                  {checkInDate
                    ? isPolicy2
                      ? formatSecondsLabel(liveElapsedSeconds)
                      : completedNetMinutes !== null
                        ? formatMinutesLabel(completedNetMinutes)
                        : formatSecondsLabel(liveNetSeconds)
                    : '00h 00m 00s'}
                </p>
                {isPolicy2 && checkInDate && !checkOutDate && (
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {isCurrentlyEarly ? 'Shift in progress' : 'Shift fulfilled'}
                  </p>
                )}
              </div>

              <div>
                <p className="text-[11px] font-medium text-slate-300">Status</p>
                <p className="mt-1 text-sm font-bold text-white">
                  {todayBadgeStatus}
                </p>
                {checkInDate && !checkOutDate && (
                  <p className="mt-0.5 text-[10px] text-violet-300">Pending Out</p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-300 mb-1.5">
                <span>
                  {isPolicy2
                    ? `Elapsed Target: 7.0h (${requiredElapsedHours}h total, 60m lunch)`
                    : 'Daily Net Target: 5h (Excl. 1 PM–2 PM Lunch)'}
                </span>
                <span className="tabular-nums font-semibold text-white">
                  {shiftProgressPct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-400 to-[#FF6B62] transition-all duration-500"
                  style={{ width: `${Math.max(checkInDate ? 4 : 0, shiftProgressPct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {attendanceError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm text-rose-800"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <p className="font-medium">{attendanceError}</p>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshAttendance()}
            disabled={isLoadingAttendance}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingAttendance ? 'animate-spin' : ''}`} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Monthly Attendance Summary */}
      <section aria-labelledby="monthly-summary-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2
              id="monthly-summary-heading"
              className="text-lg font-bold text-navy-950"
            >
              Your Attendance Summary
            </h2>
            <p className="text-xs text-slate-500">
              {formatIstMonthYear(now)} personal summary · Mon–Sat schedule
            </p>
          </div>
          <div className="inline-flex items-center gap-2 self-start rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>{monthlySummary.attendanceRate}% Attendance Rate</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Days Present"
            value={monthlySummary.presentCount}
            subtitle={isPolicy2 ? 'On-time check-in (≤ 10:00 AM)' : 'Checked in before 10:15 AM'}
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatCard
            title="Late Arrivals"
            value={monthlySummary.lateCount}
            subtitle={isPolicy2 ? 'Checked in after 10:00 AM' : 'Checked in at/after 10:15 AM'}
            icon={AlertCircle}
            tone="amber"
          />
          <StatCard
            title="Half Day / Leave"
            value={`${monthlySummary.halfDayCount} / ${monthlySummary.leaveCount}`}
            subtitle="Half day shifts / approved leaves"
            icon={CalendarOff}
            tone="rose"
          />
          <StatCard
            title="Working Hours"
            value={monthlySummary.totalNetHoursLabel}
            subtitle="Total tracked working hours"
            icon={Timer}
            tone="violet"
          />
        </div>
      </section>

      {/* Regularization Requests Section */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-navy-950">
              Your Regularization Requests
            </h2>
            <p className="text-xs text-slate-500">
              Track submitted regularizations and administrator review decisions
            </p>
          </div>

          {checkInDate && (
            <button
              type="button"
              onClick={() => handleOpenRegModal()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#54258B]/20 bg-[#54258B]/5 px-3 py-1.5 text-xs font-semibold text-[#54258B] hover:bg-[#54258B]/10 active:scale-95 transition-all"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>New Request</span>
            </button>
          )}
        </div>

        {regularizations.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            <Info className="mx-auto h-6 w-6 text-slate-400 mb-2" />
            <p className="font-semibold text-slate-700">No regularization requests</p>
            <p className="text-xs text-slate-400 mt-0.5">
              Any late check-in or early departure regularizations you submit will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-6 py-3.5">Type</th>
                  <th className="px-6 py-3.5">Reason</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5">Review Note</th>
                  <th className="px-6 py-3.5">Reviewed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {regularizations.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold text-navy-950">
                      {req.created_at ? req.created_at.slice(0, 10) : '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-violet-50 text-violet-700 border border-violet-100">
                        {req.regularization_type === 'late_check_in'
                          ? 'Late Check-in'
                          : 'Early Departure'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-700 max-w-xs truncate" title={req.reason}>
                      {req.reason}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <StatusBadge
                        status={
                          req.status === 'approved'
                            ? 'Approved'
                            : req.status === 'rejected'
                              ? 'Rejected'
                              : 'Pending'
                        }
                      />
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
                      {req.review_note || '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-500">
                      {req.reviewed_at ? req.reviewed_at.slice(0, 16).replace('T', ' ') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Leave Requests Section */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-navy-950">
              My Leave Requests
            </h2>
            <p className="text-xs text-slate-500">
              Track your leave applications, working days, and admin approval status
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onRefreshLeaves && (
              <button
                type="button"
                onClick={() => void onRefreshLeaves()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3 w-3 text-slate-500" />
                <span>Refresh</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenLeaveModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#54258B] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#291448] active:scale-95 transition-all cursor-pointer"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Apply for Leave</span>
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50/50 px-5 py-2.5 sm:px-6 overflow-x-auto">
          <Filter className="h-3.5 w-3.5 text-slate-400 shrink-0 hidden sm:block mr-1" />
          {(['All', 'Pending', 'Approved', 'Rejected', 'Cancelled'] as const).map((status) => {
            const count =
              status === 'All'
                ? leaveRequests.length
                : leaveRequests.filter((r) => r.status === status).length;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setLeaveFilter(status)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  leaveFilter === status
                    ? 'bg-navy-950 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{status}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                    leaveFilter === status
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {filteredLeaveRequests.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            <Info className="mx-auto h-6 w-6 text-slate-400 mb-2" />
            <p className="font-semibold text-slate-700">No leave requests found</p>
            <p className="text-xs text-slate-400 mt-0.5">
              {leaveFilter === 'All'
                ? 'You have not submitted any leave applications yet. Click "Apply for Leave" above to create one.'
                : `No leave requests match the "${leaveFilter}" filter.`}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-6 py-3.5">Leave Type</th>
                    <th className="px-6 py-3.5">Date Range</th>
                    <th className="px-6 py-3.5">Working Days</th>
                    <th className="px-6 py-3.5">Reason</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5">Admin Comment</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredLeaveRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold text-navy-950">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-violet-50 text-violet-700 border border-violet-100">
                          {req.leaveType}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs font-medium text-slate-700">
                        {req.startDate} to {req.endDate}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold text-navy-900">
                        {req.days} {req.days === 1 ? 'day' : 'days'}
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-700 max-w-xs truncate" title={req.reason}>
                        <div className="flex items-center gap-1.5">
                          <span className="truncate">{req.reason}</span>
                          {req.documentUrl && (
                            <a
                              href={req.documentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-violet-600 hover:text-violet-800 shrink-0"
                              title="View Supporting Document"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <StatusBadge status={req.status} />
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-600">
                        {req.adminComment || '—'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-xs">
                        {req.status === 'Pending' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelLeaveError(null);
                              setCancellingLeaveRequest(req);
                            }}
                            className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 font-semibold hover:underline"
                          >
                            <Ban className="h-3 w-3" />
                            <span>Cancel</span>
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredLeaveRequests.map((req) => (
                <div key={req.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-violet-50 text-violet-700 border border-violet-100">
                        {req.leaveType}
                      </span>
                      <p className="mt-1 text-xs font-semibold text-navy-950">
                        {req.startDate} to {req.endDate}
                      </p>
                    </div>
                    <StatusBadge status={req.status} />
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg">
                    <span>Working Days: <strong className="text-navy-950">{req.days}</strong></span>
                    {req.documentUrl && (
                      <a
                        href={req.documentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-violet-600 font-semibold"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Document</span>
                      </a>
                    )}
                  </div>

                  <p className="text-xs text-slate-700">
                    <span className="font-medium text-slate-500">Reason: </span>
                    {req.reason}
                  </p>

                  {req.adminComment && (
                    <div className="text-xs rounded bg-slate-100 p-2 text-slate-700">
                      <span className="font-semibold text-slate-600">Admin Note: </span>
                      {req.adminComment}
                    </div>
                  )}

                  {req.status === 'Pending' && (
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setCancelLeaveError(null);
                          setCancellingLeaveRequest(req);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800"
                      >
                        <Ban className="h-3 w-3" />
                        <span>Cancel Request</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Personal Recent Attendance History */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-navy-950">
              Your Recent Attendance History
            </h2>
            <p className="text-xs text-slate-500">
              Showing personal records for {employee.name} ({employee.id}) · {OFFICE_CONFIG.locationLabel}
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => void onRefreshAttendance()}
              disabled={isLoadingAttendance}
              className="mr-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3 w-3 ${isLoadingAttendance ? 'animate-spin text-violet-600' : ''}`}
              />
              <span>Refresh</span>
            </button>
            <Filter className="h-3.5 w-3.5 text-slate-400 hidden sm:block mr-0.5" />
            {(['All', 'Present', 'Late', 'Half Day', 'Incomplete'] as const).map(
              (status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setHistoryFilter(status)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    historyFilter === status
                      ? 'bg-navy-950 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {status}
                </button>
              )
            )}
          </div>
        </div>

        {isLoadingAttendance && ownHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-violet-600" />
            <div>
              <p className="text-sm font-semibold text-navy-950">
                Loading your attendance history...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Fetching records from Supabase.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-6 py-3.5">Date</th>
                    <th className="px-6 py-3.5">Check In</th>
                    <th className="px-6 py-3.5">Check Out</th>
                    <th className="px-6 py-3.5">Duration</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredHistory.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <p className="font-semibold text-navy-950">{row.date}</p>
                        <p className="text-xs text-slate-500">{row.dayLabel}</p>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap tabular-nums font-medium text-slate-700">
                        {row.checkIn ?? '—'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap tabular-nums font-medium text-slate-700">
                        {row.checkOut ?? '—'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap tabular-nums font-semibold text-navy-900">
                        {row.workingHours}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-500">{row.notes}</td>
                    </tr>
                  ))}
                  {filteredHistory.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                        {ownHistory.length === 0
                          ? 'No attendance records found yet. Click Check In Now to log your shift.'
                          : 'No personal attendance records match the selected filter.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Stack */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredHistory.map((row) => (
                <div key={row.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-navy-950">{row.date}</p>
                      <p className="text-xs text-slate-500">{row.dayLabel}</p>
                    </div>
                    <StatusBadge status={row.status} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                    <div>
                      <p className="text-slate-400">In</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-navy-900">
                        {row.checkIn ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Out</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-navy-900">
                        {row.checkOut ?? '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Duration</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-violet-700">
                        {row.workingHours}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500">{row.notes}</p>
                </div>
              ))}
              {filteredHistory.length === 0 && (
                <div className="p-8 text-center text-sm text-slate-500">
                  {ownHistory.length === 0
                    ? 'No attendance records found yet. Click Check In Now to log your shift.'
                    : 'No personal attendance records match the selected filter.'}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Regularization Submission Modal */}
      <Modal
        open={isRegModalOpen}
        onClose={() => setIsRegModalOpen(false)}
        title="Submit Attendance Regularization"
        subtitle="Request administrator approval for attendance timing regularizations."
      >
        <form onSubmit={handleSubmitRegForm} className="space-y-4 p-5 sm:p-6">
          {regError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{regError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Regularization Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRegType('late_check_in')}
                className={`rounded-xl border p-3 text-left text-xs font-semibold transition-all ${
                  regType === 'late_check_in'
                    ? 'border-[#54258B] bg-[#54258B]/5 text-[#54258B] ring-2 ring-[#54258B]/20'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Late Check-In
                <span className="block text-[11px] font-normal text-slate-500 mt-0.5">
                  Arrival after 10:00 AM IST
                </span>
              </button>

              <button
                type="button"
                onClick={() => setRegType('early_departure')}
                className={`rounded-xl border p-3 text-left text-xs font-semibold transition-all ${
                  regType === 'early_departure'
                    ? 'border-[#54258B] bg-[#54258B]/5 text-[#54258B] ring-2 ring-[#54258B]/20'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Early Departure
                <span className="block text-[11px] font-normal text-slate-500 mt-0.5">
                  Leaving before 7h elapsed
                </span>
              </button>
            </div>
          </div>

          {regType === 'early_departure' && (
            <div>
              <label
                htmlFor="proposed-checkout"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Proposed Check-Out Time
              </label>
              <input
                id="proposed-checkout"
                type="time"
                value={regProposedCheckout}
                onChange={(e) => setRegProposedCheckout(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="reg-reason"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Reason for Regularization (Required)
            </label>
            <textarea
              id="reg-reason"
              rows={3}
              value={regReason}
              onChange={(e) => setRegReason(e.target.value)}
              placeholder="Provide a clear, detailed reason for administrator review (min 4 characters)..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
            />
            <p className="mt-1 text-right text-[11px] text-slate-400">
              {regReason.trim().length} / 4 minimum characters
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsRegModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingRegularization || regReason.trim().length < 4}
              className="inline-flex items-center gap-2 rounded-xl bg-[#54258B] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#291448] disabled:opacity-50"
            >
              {isSubmittingRegularization && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Submit Request</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Early Check-Out Confirmation Modal */}
      <Modal
        open={isEarlyCheckoutModalOpen}
        onClose={() => setIsEarlyCheckoutModalOpen(false)}
        title="Early Departure Regularization"
        subtitle="Policy 2.0 requires completing a 7.0-hour elapsed shift."
      >
        <form onSubmit={handleConfirmEarlyCheckout} className="space-y-4 p-5 sm:p-6">
          <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900 space-y-1.5">
            <p className="font-bold flex items-center gap-1.5 text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              Minimum Check-Out Time Not Reached
            </p>
            <p>
              Your minimum checkout time is{' '}
              <span className="font-bold">{minCheckoutTimeLabel}</span> (7 hours total elapsed time).
            </p>
            <p className="text-amber-800">
              To check out early at {formatIstShortTime(now)}, company policy requires submitting an early departure reason for administrator review.
            </p>
          </div>

          {earlyCheckoutError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{earlyCheckoutError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="early-reason"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Reason for Early Departure (Required)
            </label>
            <textarea
              id="early-reason"
              rows={3}
              value={earlyCheckoutReason}
              onChange={(e) => setEarlyCheckoutReason(e.target.value)}
              placeholder="e.g. Doctor's appointment, family emergency, official site visit..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
            />
            <p className="mt-1 text-right text-[11px] text-slate-400">
              {earlyCheckoutReason.trim().length} / 4 minimum characters
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsEarlyCheckoutModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Keep Working
            </button>
            <button
              type="submit"
              disabled={isCheckingOut || earlyCheckoutReason.trim().length < 4}
              className="inline-flex items-center gap-2 rounded-xl bg-[#54258B] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#291448] disabled:opacity-50"
            >
              {isCheckingOut && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Submit &amp; Check Out</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Apply for Leave Modal */}
      <Modal
        open={isLeaveModalOpen}
        onClose={() => setIsLeaveModalOpen(false)}
        title="Apply for Leave"
        subtitle="Submit a leave application for administrator review."
      >
        <form onSubmit={handleSubmitLeaveForm} className="space-y-4 p-5 sm:p-6">
          {leaveFormError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{leaveFormError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Leave Type
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  'Casual Leave',
                  'Sick Leave',
                  'Annual Leave',
                  'Emergency Leave',
                  'Unpaid Leave',
                ] as const
              ).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setLeaveType(type)}
                  className={`rounded-xl border p-2.5 text-left text-xs font-semibold transition-all ${
                    leaveType === type
                      ? 'border-[#54258B] bg-[#54258B]/5 text-[#54258B] ring-2 ring-[#54258B]/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="leave-start-date"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Start Date
              </label>
              <input
                id="leave-start-date"
                type="date"
                value={leaveStartDate}
                onChange={(e) => setLeaveStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
                required
              />
            </div>

            <div>
              <label
                htmlFor="leave-end-date"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                End Date
              </label>
              <input
                id="leave-end-date"
                type="date"
                value={leaveEndDate}
                min={leaveStartDate || undefined}
                onChange={(e) => setLeaveEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
                required
              />
            </div>
          </div>

          {/* Working Days Calculation & Overlap Feedback Pill */}
          {leaveStartDate && leaveEndDate && (
            <div>
              {leaveEndDate < leaveStartDate ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>End date cannot be earlier than start date.</span>
                </div>
              ) : conflictingLeave ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Overlap warning: You already have a {conflictingLeave.status} leave for{' '}
                    {conflictingLeave.startDate} to {conflictingLeave.endDate}.
                  </span>
                </div>
              ) : calculatedLeaveWorkingDays === 0 ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    Selected date range contains 0 working days (all dates fall on weekly holidays or company holidays).
                  </span>
                </div>
              ) : (
                <div className="rounded-xl border border-violet-100 bg-violet-50/70 p-3 text-xs text-violet-900 flex items-center justify-between">
                  <span className="font-medium">
                    Calculated working days (excluding Sundays &amp; holidays):
                  </span>
                  <span className="font-bold text-sm text-violet-950">
                    {calculatedLeaveWorkingDays} {calculatedLeaveWorkingDays === 1 ? 'day' : 'days'}
                  </span>
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="leave-reason"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Reason for Leave (Required)
            </label>
            <textarea
              id="leave-reason"
              rows={3}
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="State the reason for your leave request (min 4 characters)..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
              required
            />
            <p className="mt-1 text-right text-[11px] text-slate-400">
              {leaveReason.trim().length} / 4 minimum characters
            </p>
          </div>

          <div>
            <label
              htmlFor="leave-doc-url"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
            >
              Supporting Document URL (Optional)
            </label>
            <input
              id="leave-doc-url"
              type="url"
              value={leaveDocumentUrl}
              onChange={(e) => setLeaveDocumentUrl(e.target.value)}
              placeholder="https://drive.google.com/... or medical cert link"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsLeaveModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                isSubmittingLeave ||
                !leaveStartDate ||
                !leaveEndDate ||
                leaveEndDate < leaveStartDate ||
                calculatedLeaveWorkingDays === 0 ||
                conflictingLeave !== null ||
                leaveReason.trim().length < 4
              }
              className="inline-flex items-center gap-2 rounded-xl bg-[#54258B] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#291448] disabled:opacity-50 cursor-pointer"
            >
              {isSubmittingLeave && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Submit Leave Request</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Cancel Leave Request Modal */}
      <Modal
        open={cancellingLeaveRequest !== null}
        onClose={() => setCancellingLeaveRequest(null)}
        title="Cancel Leave Request"
        subtitle="Confirm cancellation of this pending leave application."
      >
        <div className="space-y-4 p-5 sm:p-6">
          {cancellingLeaveRequest && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs text-slate-700">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-navy-950">
                  {cancellingLeaveRequest.leaveType}
                </span>
                <span className="font-bold text-violet-700">
                  {cancellingLeaveRequest.days} {cancellingLeaveRequest.days === 1 ? 'day' : 'days'}
                </span>
              </div>
              <p className="text-slate-600">
                <span className="font-medium text-slate-500">Dates: </span>
                {cancellingLeaveRequest.startDate} to {cancellingLeaveRequest.endDate}
              </p>
              <p className="text-slate-600">
                <span className="font-medium text-slate-500">Reason: </span>
                {cancellingLeaveRequest.reason}
              </p>
            </div>
          )}

          {cancelLeaveError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{cancelLeaveError}</span>
            </div>
          )}

          <p className="text-xs text-slate-500">
            Are you sure you want to cancel this request? This action cannot be undone.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCancellingLeaveRequest(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Keep Request
            </button>
            <button
              type="button"
              onClick={handleConfirmCancelLeave}
              disabled={isCancellingLeave}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              {isCancellingLeave && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Confirm Cancellation</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
