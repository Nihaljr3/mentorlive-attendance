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
  RotateCcw,
  Filter,
  Coffee,
  CalendarOff,
} from 'lucide-react';
import type {
  AttendanceStatus,
  Employee,
  EmployeeHistoryRecord,
} from '../types/attendance';
import { OFFICE_CONFIG } from '../data/mockData';
import {
  NET_TARGET_MINUTES,
  calculateLiveNetWorkingSeconds,
  calculateNetWorkingMinutes,
  classifyCheckInDate,
  formatIstClockTime,
  formatIstLongDate,
  formatIstMonthYear,
  formatIstShortTime,
  formatMinutesLabel,
  formatSecondsLabel,
  getCheckInEligibility,
  getIstMinutesFromDate,
} from '../utils/attendanceUtils';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StatCard } from '../components/ui/StatCard';

interface EmployeeDashboardProps {
  employee: Employee;
  history: EmployeeHistoryRecord[];
  checkInDate: Date | null;
  checkOutDate: Date | null;
  todayLogStatus?: AttendanceStatus;
  onCheckIn: (timestamp: Date) => void;
  onCheckOut: (timestamp: Date) => void;
  onResetTodayPunch: () => void;
}

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({
  employee,
  history,
  checkInDate,
  checkOutDate,
  todayLogStatus,
  onCheckIn,
  onCheckOut,
  onResetTodayPunch,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [historyFilter, setHistoryFilter] = useState<'All' | AttendanceStatus>('All');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const greeting = useMemo(() => {
    const minutes = getIstMinutesFromDate(now);
    const hour = Math.floor(minutes / 60);
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, [now]);

  const fullDateLabel = useMemo(() => formatIstLongDate(now), [now]);

  const checkInEligibility = useMemo(() => getCheckInEligibility(now), [now]);

  const isOnLeaveToday =
    employee.accountStatus === 'On Leave' || todayLogStatus === 'Leave';

  const accountRestrictionReason =
    employee.accountStatus === 'Inactive'
      ? 'Inactive employee account cannot check in.'
      : isOnLeaveToday
        ? 'Account is marked On Leave today.'
        : null;

  const canCheckIn =
    !checkInDate && !accountRestrictionReason && checkInEligibility.allowed;

  // Strict employee isolation: only records belonging to the logged-in employee
  const ownHistory = useMemo(
    () => history.filter((row) => row.employeeId === employee.id),
    [history, employee.id]
  );

  const liveNetSeconds = useMemo(() => {
    if (!checkInDate) return 0;
    const endPoint = checkOutDate ?? now;
    return calculateLiveNetWorkingSeconds(checkInDate, endPoint);
  }, [checkInDate, checkOutDate, now]);

  const completedNetMinutes = useMemo(() => {
    if (!checkInDate || !checkOutDate) return null;
    return calculateNetWorkingMinutes(
      formatIstShortTime(checkInDate),
      formatIstShortTime(checkOutDate)
    );
  }, [checkInDate, checkOutDate]);

  const targetSeconds = NET_TARGET_MINUTES * 60; // 5 hours net (18,000s)
  const shiftProgressPct = useMemo(() => {
    if (!checkInDate) return 0;
    const effectiveSecs =
      completedNetMinutes !== null ? completedNetMinutes * 60 : liveNetSeconds;
    return Math.min(100, Math.round((effectiveSecs / targetSeconds) * 100));
  }, [checkInDate, completedNetMinutes, liveNetSeconds, targetSeconds]);

  const todayCheckInClassification = useMemo(() => {
    if (!checkInDate) return null;
    return classifyCheckInDate(checkInDate);
  }, [checkInDate]);

  const todayBadgeStatus:
    | 'Present'
    | 'Late'
    | 'Incomplete'
    | 'Leave'
    | 'Inactive'
    | 'Not Checked In' =
    employee.accountStatus === 'Inactive'
      ? 'Inactive'
      : isOnLeaveToday && !checkInDate
        ? 'Leave'
        : !checkInDate
          ? 'Not Checked In'
          : !checkOutDate
            ? 'Incomplete'
            : (todayCheckInClassification ?? 'Present');

  // Monthly attendance summary derived strictly from this employee's records
  const monthlySummary = useMemo(() => {
    const presentCount = ownHistory.filter((r) => r.status === 'Present').length;
    const lateCount = ownHistory.filter((r) => r.status === 'Late').length;
    const leaveCount = ownHistory.filter((r) => r.status === 'Leave').length;
    const absentCount = ownHistory.filter((r) => r.status === 'Absent').length;
    const incompleteCount = ownHistory.filter((r) => r.status === 'Incomplete').length;

    const totalHistoricalMinutes = ownHistory.reduce((sum, row) => {
      if (row.id.startsWith('HIS-TODAY')) return sum;
      return sum + calculateNetWorkingMinutes(row.checkIn, row.checkOut);
    }, 0);

    const todayMinutes = checkInDate
      ? completedNetMinutes ?? Math.floor(liveNetSeconds / 60)
      : 0;

    const totalNetMinutes = totalHistoricalMinutes + todayMinutes;
    const trackedCount =
      presentCount + lateCount + leaveCount + absentCount + incompleteCount;
    const attendanceRate =
      trackedCount > 0
        ? Math.round(((presentCount + lateCount) / trackedCount) * 100)
        : 0;

    return {
      presentCount,
      lateCount,
      leaveCount,
      absentCount,
      totalNetHoursLabel: formatMinutesLabel(totalNetMinutes),
      attendanceRate,
    };
  }, [ownHistory, checkInDate, completedNetMinutes, liveNetSeconds]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'All') return ownHistory;
    return ownHistory.filter((item) => item.status === historyFilter);
  }, [ownHistory, historyFilter]);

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
                <span className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                  Demo Data
                </span>
              </div>
              <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-navy-950">
                {greeting}, {employee.name.split(' ')[0]}!
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {employee.role} · Viewing your personal attendance records only
              </p>
            </div>

            <div className="flex items-center gap-2 self-start">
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
                <p className="text-[11px] font-medium text-slate-500">Office Time</p>
                <p className="font-semibold text-navy-950">
                  {OFFICE_CONFIG.officeTimeShort} (5h Net)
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
                  {OFFICE_CONFIG.lunchBreakShort}
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons: Check-in & Check-out */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onCheckIn(new Date())}
                disabled={!canCheckIn}
                className={`flex items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-sm font-semibold transition-all ${
                  canCheckIn
                    ? 'bg-violet-600 text-white shadow-sm shadow-violet-200 hover:bg-violet-700 active:scale-[0.99]'
                    : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                }`}
              >
                <LogIn className="h-4 w-4" />
                <span>
                  {checkInDate
                    ? `Checked In (${formatIstShortTime(checkInDate)})`
                    : checkInEligibility.code === 'SUNDAY'
                      ? 'Check-In Disabled (Sunday)'
                      : 'Check In Now'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onCheckOut(new Date())}
                disabled={!checkInDate || Boolean(checkOutDate)}
                className={`flex items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-sm font-semibold transition-all ${
                  checkInDate && !checkOutDate
                    ? 'bg-navy-950 text-white shadow-sm hover:bg-navy-900 active:scale-[0.99]'
                    : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                }`}
              >
                <LogOutIcon className="h-4 w-4" />
                <span>
                  {checkOutDate
                    ? `Checked Out (${formatIstShortTime(checkOutDate)})`
                    : 'Check Out'}
                </span>
              </button>
            </div>

            {!checkInDate && (accountRestrictionReason || !checkInEligibility.allowed) && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs font-medium text-amber-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>{accountRestrictionReason ?? checkInEligibility.reason}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Rule: Check-in <span className="font-semibold text-navy-900">10:00 AM–4:00 PM IST</span> · Before <span className="font-semibold text-navy-900">10:15 AM</span> = Present · At/after <span className="font-semibold text-navy-900">10:15 AM</span> = Late · Missing check-out = Incomplete
              </span>
              {checkInDate && (
                <button
                  type="button"
                  onClick={onResetTodayPunch}
                  className="inline-flex items-center gap-1 font-semibold text-violet-600 hover:text-violet-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Demo Punch
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Clock + Today's Status & Net Working Hours Panel */}
        <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-violet-950 p-5 sm:p-7 text-white shadow-card flex flex-col justify-between gap-6">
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

          {/* Today's Status & Net Working Hours Breakdown */}
          <div className="rounded-xl border border-white/10 bg-white/[0.06] p-4 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center sm:text-left">
              <div>
                <p className="text-[11px] font-medium text-slate-300">Check In</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-white">
                  {checkInDate ? formatIstShortTime(checkInDate) : '-- : --'}
                </p>
                {todayCheckInClassification && (
                  <p className="mt-0.5 text-[10px] font-semibold text-violet-300">
                    {!checkOutDate
                      ? `${todayCheckInClassification} · Incomplete until out`
                      : todayCheckInClassification}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-300">Check Out</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-white">
                  {checkOutDate ? formatIstShortTime(checkOutDate) : '-- : --'}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-300">Net Hours</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-violet-300">
                  {checkInDate
                    ? completedNetMinutes !== null
                      ? formatMinutesLabel(completedNetMinutes)
                      : formatSecondsLabel(liveNetSeconds)
                    : '00h 00m 00s'}
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-300 mb-1.5">
                <span>Daily Net Target: 5h (Excl. 1 PM–2 PM Lunch)</span>
                <span className="tabular-nums font-semibold text-white">
                  {shiftProgressPct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-400 to-violet-300 transition-all duration-500"
                  style={{ width: `${Math.max(checkInDate ? 4 : 0, shiftProgressPct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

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
              {formatIstMonthYear(now)} personal summary · Mon–Sat schedule (5h net/day) · Sample Data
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
            subtitle="Checked in before 10:15 AM"
            icon={CheckCircle2}
            tone="emerald"
          />
          <StatCard
            title="Late Arrivals"
            value={monthlySummary.lateCount}
            subtitle="Checked in at/after 10:15 AM"
            icon={AlertCircle}
            tone="amber"
          />
          <StatCard
            title="Leave / Absent"
            value={`${monthlySummary.leaveCount} / ${monthlySummary.absentCount}`}
            subtitle="Approved leave vs absent"
            icon={CalendarOff}
            tone="rose"
          />
          <StatCard
            title="Net Working Hours"
            value={monthlySummary.totalNetHoursLabel}
            subtitle="Excluding 1 PM–2 PM lunch"
            icon={Timer}
            tone="violet"
          />
        </div>
      </section>

      {/* Personal Recent Attendance History */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-navy-950">
              Your Recent Attendance History
            </h2>
            <p className="text-xs text-slate-500">
              Showing personal records for {employee.name} ({employee.id}) · {OFFICE_CONFIG.locationLabel} · Sample Data
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <Filter className="h-3.5 w-3.5 text-slate-400 hidden sm:block mr-0.5" />
            {(['All', 'Present', 'Late', 'Leave', 'Absent', 'Incomplete'] as const).map(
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

        {/* Desktop & Tablet Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3.5">Date</th>
                <th className="px-6 py-3.5">Check In</th>
                <th className="px-6 py-3.5">Check Out</th>
                <th className="px-6 py-3.5">Net Hours (Excl. Lunch)</th>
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
                    No personal attendance records match the selected filter.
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
                  <p className="text-slate-400">Net Hours</p>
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
              No personal attendance records match this filter.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
