import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  UserCheck,
  ClockAlert,
  UserX,
  AlertTriangle,
  Search,
  ArrowUpRight,
  Building2,
  CalendarOff,
  Edit3,
  History,
  Mail,
  Clock,
  FileText,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import type {
  AdminSection,
  AttendanceAuditEntry,
  AttendanceStatus,
  Employee,
  RegularizationRequest,
  TodayAttendanceRecord,
} from '../types/attendance';
import { DEPARTMENTS, OFFICE_CONFIG } from '../data/mockData';
import {
  LATE_CUTOFF_MINUTES,
  OFFICE_CLOSE_MINUTES,
  OFFICE_OPEN_MINUTES,
  calculateNetWorkingMinutes,
  formatDisplayTimeFrom24h,
  formatIstShortDate,
  formatMinutesLabel,
  isSundayInIst,
  parseTimeToMinutes,
  toInputTimeValue,
} from '../utils/attendanceUtils';
import { StatCard } from '../components/ui/StatCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';

export interface ManualCorrectionPayload {
  recordId: string;
  newStatus: AttendanceStatus;
  newCheckIn: string | null;
  newCheckOut: string | null;
  newWorkingHours: string;
  reason: string;
}

interface AdminDashboardProps {
  employees: Employee[];
  attendanceRecords: TodayAttendanceRecord[];
  auditHistory: AttendanceAuditEntry[];
  pendingLeavesCount: number;
  dailySummaryRecipient: string;
  dailySummaryTimeIst: string;
  regularizations?: RegularizationRequest[];
  isReviewingRegularization?: boolean;
  onNavigate: (section: AdminSection) => void;
  onApplyCorrection: (payload: ManualCorrectionPayload) => void;
  onReviewRegularization?: (
    regularizationId: string,
    decision: 'approved' | 'rejected',
    reviewNote?: string
  ) => Promise<boolean>;
  onRefreshRegularizations?: () => Promise<void>;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  employees,
  attendanceRecords,
  auditHistory,
  pendingLeavesCount,
  dailySummaryRecipient,
  dailySummaryTimeIst,
  regularizations = [],
  isReviewingRegularization = false,
  onNavigate,
  onApplyCorrection,
  onReviewRegularization,
  onRefreshRegularizations,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | AttendanceStatus>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');

  // Review Regularization Modal State
  const [selectedRegForReview, setSelectedRegForReview] = useState<RegularizationRequest | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'approved' | 'rejected'>('approved');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const isSunday = useMemo(() => isSundayInIst(now), [now]);
  const todayLabel = useMemo(() => formatIstShortDate(now), [now]);

  const pendingRegularizations = useMemo(
    () => regularizations.filter((r) => r.status === 'pending'),
    [regularizations]
  );

  // Manual Correction Modal State
  const [editingRecord, setEditingRecord] = useState<TodayAttendanceRecord | null>(
    null
  );
  const [editStatus, setEditStatus] = useState<AttendanceStatus>('Present');
  const [editCheckIn24, setEditCheckIn24] = useState('');
  const [editCheckOut24, setEditCheckOut24] = useState('');
  const [editReason, setEditReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [timeError, setTimeError] = useState('');

  const stats = useMemo(() => {
    const total = employees.length;
    const inactiveCount = employees.filter((e) => e.accountStatus === 'Inactive').length;
    const scheduledCount = isSunday ? 0 : total - inactiveCount;
    const present = attendanceRecords.filter((r) => r.status === 'Present').length;
    const late = attendanceRecords.filter((r) => r.status === 'Late').length;
    const halfDay = attendanceRecords.filter((r) => r.status === 'Half Day').length;
    const absent = attendanceRecords.filter((r) => r.status === 'Absent').length;
    const leave = attendanceRecords.filter((r) => r.status === 'Leave').length;
    const incomplete = attendanceRecords.filter(
      (r) => r.status === 'Incomplete'
    ).length;

    const attended = present + late + halfDay + incomplete;
    const rate =
      scheduledCount > 0 ? Math.round((attended / scheduledCount) * 100) : 0;

    return {
      total,
      inactiveCount,
      scheduledCount,
      present,
      late,
      halfDay,
      absent,
      leave,
      incomplete,
      rate,
    };
  }, [employees, attendanceRecords, isSunday]);

  // 4 PM Summary Preview Modal
  const [summaryPreviewOpen, setSummaryPreviewOpen] = useState(false);

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return attendanceRecords.filter((record) => {
      const matchesQuery =
        !query ||
        record.employeeName.toLowerCase().includes(query) ||
        record.employeeId.toLowerCase().includes(query) ||
        record.role.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'All' || record.status === statusFilter;

      const matchesDepartment =
        departmentFilter === 'All' || record.department === departmentFilter;

      return matchesQuery && matchesStatus && matchesDepartment;
    });
  }, [attendanceRecords, searchQuery, statusFilter, departmentFilter]);

  const openCorrectionModal = (record: TodayAttendanceRecord) => {
    setEditingRecord(record);
    setEditStatus(record.status);
    setEditCheckIn24(toInputTimeValue(record.checkIn));
    setEditCheckOut24(toInputTimeValue(record.checkOut));
    setEditReason('');
    setReasonError('');
    setTimeError('');
  };

  const handleStatusChangeInModal = (nextStatus: AttendanceStatus) => {
    setEditStatus(nextStatus);
    setTimeError('');
    if (nextStatus === 'Absent' || nextStatus === 'Leave') {
      setEditCheckIn24('');
      setEditCheckOut24('');
    } else if (nextStatus === 'Incomplete') {
      if (!editCheckIn24) setEditCheckIn24('10:05');
      setEditCheckOut24('');
    } else {
      if (!editCheckIn24) {
        setEditCheckIn24(nextStatus === 'Late' ? '10:20' : '10:00');
      }
      if (!editCheckOut24) {
        setEditCheckOut24('16:00');
      }
    }
  };

  const previewCalculatedHours = useMemo(() => {
    if (editStatus === 'Absent' || editStatus === 'Leave') return '00h 00m';
    const inStr = editCheckIn24 ? formatDisplayTimeFrom24h(editCheckIn24) : null;
    const outStr = editCheckOut24 ? formatDisplayTimeFrom24h(editCheckOut24) : null;
    if (!inStr) return '00h 00m';
    if (editStatus === 'Incomplete' || !outStr) return 'Pending Check-Out';
    const netMins = calculateNetWorkingMinutes(inStr, outStr);
    return formatMinutesLabel(netMins);
  }, [editStatus, editCheckIn24, editCheckOut24]);

  const handleCorrectionSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingRecord) return;

    setTimeError('');

    if (editStatus === 'Present' || editStatus === 'Late' || editStatus === 'Incomplete') {
      const inMins = parseTimeToMinutes(editCheckIn24);
      if (inMins === null) {
        setTimeError('Check-in time is required for Present, Late, or Incomplete status.');
        return;
      }
      if (inMins < OFFICE_OPEN_MINUTES || inMins > OFFICE_CLOSE_MINUTES) {
        setTimeError('Check-in time must be within mentorLive hours (10:00 AM – 4:00 PM IST).');
        return;
      }
      if (editStatus === 'Present' && inMins >= LATE_CUTOFF_MINUTES) {
        setTimeError('Check-in at or after 10:15 AM must use Late or Incomplete status.');
        return;
      }
      if (editStatus === 'Late' && inMins < LATE_CUTOFF_MINUTES) {
        setTimeError('Check-in before 10:15 AM must use Present status.');
        return;
      }
      if (editStatus === 'Present' || editStatus === 'Late') {
        const outMins = parseTimeToMinutes(editCheckOut24);
        if (outMins === null) {
          setTimeError('Check-out is required for Present/Late. Choose Incomplete if check-out is missing.');
          return;
        }
        if (outMins <= inMins) {
          setTimeError('Check-out time must be later than check-in time.');
          return;
        }
      }
    }

    const trimmedReason = editReason.trim();
    if (trimmedReason.length < 4) {
      setReasonError(
        'Please enter a clear mandatory reason (at least 4 characters) for the audit log.'
      );
      return;
    }

    const formattedIn =
      editStatus === 'Absent' || editStatus === 'Leave' || !editCheckIn24
        ? null
        : formatDisplayTimeFrom24h(editCheckIn24);
    const formattedOut =
      editStatus === 'Absent' ||
      editStatus === 'Leave' ||
      editStatus === 'Incomplete' ||
      !editCheckOut24
        ? null
        : formatDisplayTimeFrom24h(editCheckOut24);

    onApplyCorrection({
      recordId: editingRecord.id,
      newStatus: editStatus,
      newCheckIn: formattedIn,
      newCheckOut: formattedOut,
      newWorkingHours: previewCalculatedHours,
      reason: trimmedReason,
    });
    setEditingRecord(null);
  };

  const getInitials = (name: string) =>
    name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

  const formattedDigestTime =
    formatDisplayTimeFrom24h(dailySummaryTimeIst) ?? '04:00 PM';

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Top Action Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
              Today&apos;s Workforce Overview
            </h2>
            <span className="inline-flex items-center rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-semibold text-navy-800">
              {OFFICE_CONFIG.locationLabel} · {OFFICE_CONFIG.officeTimeShort} IST
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {todayLabel} · {stats.scheduledCount} scheduled of {stats.total} employees ({stats.inactiveCount} inactive) · Sample Data
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('pending-regularizations-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              pendingRegularizations.length > 0
                ? 'border-amber-300 bg-amber-50 text-amber-900 shadow-sm'
                : 'border-slate-200 bg-white text-navy-900 hover:bg-slate-50'
            }`}
          >
            <span>Regularizations</span>
            {pendingRegularizations.length > 0 && (
              <span className="rounded-full bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {pendingRegularizations.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('leaves')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 hover:border-violet-300 hover:bg-violet-50/50 transition-colors"
          >
            <span>Leave Requests</span>
            {pendingLeavesCount > 0 && (
              <span className="rounded-full bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {pendingLeavesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 hover:border-violet-300 hover:bg-violet-50/50 transition-colors"
          >
            <span>Attendance Reports</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-violet-600" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('employees')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy-950 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-900 transition-colors"
          >
            <Users className="h-3.5 w-3.5 text-violet-300" />
            <span>Manage Employees</span>
          </button>
        </div>
      </div>

      {isSunday && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-5 py-3.5 text-sm text-amber-900">
          <CalendarOff className="h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Sunday Weekly Holiday ({todayLabel})</p>
            <p className="text-xs text-amber-800">
              0 of {stats.total} roster employees are scheduled today. Check-ins are disabled per mentorLive policy.
            </p>
          </div>
        </div>
      )}

      {/* 6 Core KPI Cards: Total, Present, Late, Absent, Leave, Incomplete */}
      <section
        aria-label="Attendance summary statistics"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      >
        <StatCard
          title="Total Employees"
          value={stats.total}
          subtitle={
            isSunday
              ? 'Sunday holiday · 0 scheduled'
              : `${stats.scheduledCount} scheduled · ${stats.inactiveCount} inactive`
          }
          icon={Users}
          tone="navy"
          active={statusFilter === 'All'}
          onClick={() => setStatusFilter('All')}
        />
        <StatCard
          title="Present"
          value={stats.present}
          subtitle="Before 10:15 AM"
          icon={UserCheck}
          tone="emerald"
          active={statusFilter === 'Present'}
          onClick={() =>
            setStatusFilter((prev) => (prev === 'Present' ? 'All' : 'Present'))
          }
        />
        <StatCard
          title="Late"
          value={stats.late}
          subtitle="At/after 10:15 AM"
          icon={ClockAlert}
          tone="amber"
          active={statusFilter === 'Late'}
          onClick={() =>
            setStatusFilter((prev) => (prev === 'Late' ? 'All' : 'Late'))
          }
        />
        <StatCard
          title="Absent"
          value={stats.absent}
          subtitle="No check-in"
          icon={UserX}
          tone="rose"
          active={statusFilter === 'Absent'}
          onClick={() =>
            setStatusFilter((prev) => (prev === 'Absent' ? 'All' : 'Absent'))
          }
        />
        <StatCard
          title="Leave"
          value={stats.leave}
          subtitle="Approved leave"
          icon={CalendarOff}
          tone="navy"
          active={statusFilter === 'Leave'}
          onClick={() =>
            setStatusFilter((prev) => (prev === 'Leave' ? 'All' : 'Leave'))
          }
        />
        <StatCard
          title="Incomplete"
          value={stats.incomplete}
          subtitle="No check-out"
          icon={AlertTriangle}
          tone="violet"
          active={statusFilter === 'Incomplete'}
          onClick={() =>
            setStatusFilter((prev) =>
              prev === 'Incomplete' ? 'All' : 'Incomplete'
            )
          }
        />
      </section>

      {/* 4:00 PM IST Daily Attendance Summary Panel */}
      <section className="rounded-2xl border border-violet-200/80 bg-gradient-to-r from-navy-950 via-navy-900 to-violet-950 p-5 sm:p-6 text-white shadow-card">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-violet-200">
              <Clock className="h-3.5 w-3.5" />
              <span>Daily Summary Schedule: {formattedDigestTime} IST</span>
            </div>
            <h3 className="text-lg font-bold text-white">
              4:00 PM IST Daily Attendance Summary
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-violet-300 shrink-0" />
              <span>Digest recipient:</span>
              <span className="font-semibold text-white">{dailySummaryRecipient}</span>
              <span className="text-slate-400">· Demo preview</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 text-center">
              <div>
                <p className="text-[10px] text-slate-300">Present</p>
                <p className="text-sm font-bold tabular-nums text-emerald-300">
                  {stats.present}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-300">Late</p>
                <p className="text-sm font-bold tabular-nums text-amber-300">
                  {stats.late}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-300">Absent</p>
                <p className="text-sm font-bold tabular-nums text-rose-300">
                  {stats.absent}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-300">Leave</p>
                <p className="text-sm font-bold tabular-nums text-sky-300">
                  {stats.leave}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-300">Incomplete</p>
                <p className="text-sm font-bold tabular-nums text-violet-300">
                  {stats.incomplete}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-300">Rate</p>
                <p className="text-sm font-bold tabular-nums text-white">
                  {stats.rate}%
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSummaryPreviewOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-navy-950 shadow-sm hover:bg-violet-50 transition-colors"
            >
              <FileText className="h-3.5 w-3.5 text-violet-600" />
              Preview 4 PM Digest
            </button>
          </div>
        </div>
      </section>

      {/* Pending Attendance Regularizations Section */}
      <section
        id="pending-regularizations-section"
        className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-navy-950">
                  Pending Regularization Requests
                </h3>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                  {pendingRegularizations.length} Pending
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Review employee late check-in and early departure regularization submissions
              </p>
            </div>
          </div>

          {onRefreshRegularizations && (
            <button
              type="button"
              onClick={() => void onRefreshRegularizations()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Refresh</span>
            </button>
          )}
        </div>

        {pendingRegularizations.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-500 mb-2" />
            <p className="font-semibold text-slate-800">All Regularizations Up to Date</p>
            <p className="text-xs text-slate-400 mt-0.5">
              There are no pending employee regularization requests awaiting administrator review.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3.5">Employee</th>
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-6 py-3.5">Type</th>
                  <th className="px-6 py-3.5">Reason</th>
                  <th className="px-6 py-3.5">Proposed Time</th>
                  <th className="px-6 py-3.5">Submitted</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pendingRegularizations.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#54258B]/10 text-[#54258B] text-xs font-bold">
                          {req.employee_name ? getInitials(req.employee_name) : 'EM'}
                        </div>
                        <div>
                          <p className="font-semibold text-navy-950 text-xs">
                            {req.employee_name || 'Employee'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {req.employee_code || req.user_id.slice(0, 8)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-medium text-slate-700">
                      {req.created_at ? req.created_at.slice(0, 10) : 'Today'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        {req.regularization_type === 'late_check_in'
                          ? 'Late Check-in'
                          : 'Early Departure'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-700 max-w-xs truncate" title={req.reason}>
                      {req.reason}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-500">
                      {req.proposed_checkout_at
                        ? req.proposed_checkout_at.slice(11, 16)
                        : '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-400">
                      {req.created_at ? req.created_at.slice(11, 16) : '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRegForReview(req);
                            setReviewDecision('approved');
                            setReviewNote('');
                            setReviewError(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRegForReview(req);
                            setReviewDecision('rejected');
                            setReviewNote('');
                            setReviewError(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Today's Attendance Table Card */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-navy-950">
                Today&apos;s Attendance Log ({todayLabel})
              </h3>
              <p className="text-xs text-slate-500">
                {isSunday
                  ? 'Weekly holiday — no shifts scheduled today.'
                  : `Showing ${filteredRecords.length} of ${stats.scheduledCount} scheduled employees (${stats.total} total roster · ${stats.inactiveCount} inactive excluded) · Sample Data`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Present', 'Late', 'Half Day', 'Absent', 'Leave', 'Incomplete'] as const).map(
                (status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      statusFilter === status
                        ? 'bg-violet-600 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {status}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Search & Department Filter */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by employee name, ID (e.g. ML-1001), or role..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10"
              />
            </div>

            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 sm:w-56"
            >
              <option value="All">All Departments</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Desktop & Tablet Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3.5">Employee</th>
                <th className="px-6 py-3.5">Department & Office</th>
                <th className="px-6 py-3.5">Check In</th>
                <th className="px-6 py-3.5">Check Out</th>
                <th className="px-6 py-3.5">Net Hours</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Correction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRecords.map((record) => (
                <tr
                  key={record.id}
                  className="hover:bg-slate-50/70 transition-colors"
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${record.avatarColor}`}
                      >
                        {getInitials(record.employeeName)}
                      </div>
                      <div>
                        <p className="font-semibold text-navy-950">
                          {record.employeeName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {record.employeeId} · {record.role}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <p className="font-medium text-slate-700">{record.department}</p>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-400">
                      <Building2 className="h-3 w-3" />
                      {record.location}
                    </p>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap tabular-nums font-medium text-slate-700">
                    {record.checkIn ?? '—'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap tabular-nums font-medium text-slate-700">
                    {record.checkOut ?? '—'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap tabular-nums font-semibold text-navy-900">
                    {record.workingHours}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <StatusBadge status={record.status} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right">
                    <button
                      type="button"
                      onClick={() => openCorrectionModal(record)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 transition-colors"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Correct
                    </button>
                  </td>
                </tr>
              ))}
              {filteredRecords.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    No matching attendance records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card Stack */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredRecords.map((record) => (
            <div key={record.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${record.avatarColor}`}
                  >
                    {getInitials(record.employeeName)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-navy-950">
                      {record.employeeName}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {record.employeeId} · {record.department}
                    </p>
                  </div>
                </div>
                <StatusBadge status={record.status} />
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                <div>
                  <p className="text-slate-400">Check In</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-navy-900">
                    {record.checkIn ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Check Out</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-navy-900">
                    {record.checkOut ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Net Hours</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-violet-700 truncate">
                    {record.workingHours}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  {record.location}
                </span>
                <button
                  type="button"
                  onClick={() => openCorrectionModal(record)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-navy-900 hover:border-violet-300 hover:text-violet-700"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Correct
                </button>
              </div>
            </div>
          ))}
          {filteredRecords.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500">
              No matching attendance records found.
            </div>
          )}
        </div>
      </section>

      {/* Manual Correction Audit History Panel */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-navy-950">
                Attendance Correction Audit History
              </h3>
              <p className="text-xs text-slate-500">
                Immutable log of every manual attendance adjustment and mandatory reason
              </p>
            </div>
          </div>
          <span className="inline-flex items-center self-start sm:self-auto rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
            {auditHistory.length} Audit Record(s)
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {auditHistory.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 px-5 py-4 sm:px-6 hover:bg-slate-50/50 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-navy-50 px-2 py-0.5 text-[11px] font-bold text-navy-900">
                    {entry.employeeId}
                  </span>
                  <span className="text-sm font-bold text-navy-950">
                    {entry.employeeName}
                  </span>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="text-xs font-medium text-slate-600">
                    {entry.previousStatus} ({entry.previousCheckIn ?? '—'} /{' '}
                    {entry.previousCheckOut ?? '—'}) →{' '}
                    <span className="font-semibold text-violet-700">
                      {entry.newStatus}
                    </span>{' '}
                    ({entry.newCheckIn ?? '—'} / {entry.newCheckOut ?? '—'})
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-navy-900">Reason:</span>{' '}
                  {entry.reason}
                </p>
              </div>

              <div className="text-xs text-slate-400 shrink-0 lg:text-right">
                <p className="font-semibold text-slate-600">
                  By {entry.adminName} ({entry.adminEmail})
                </p>
                <p>{entry.timestampIst}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Manual Attendance Correction Modal */}
      <Modal
        open={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        title="Manual Attendance Correction"
        subtitle={
          editingRecord
            ? `${editingRecord.employeeName} (${editingRecord.employeeId}) · ${editingRecord.department}`
            : ''
        }
      >
        {editingRecord && (
          <form onSubmit={handleCorrectionSubmit} className="space-y-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
              <span>
                Current: <strong className="text-navy-950">{editingRecord.status}</strong>{' '}
                ({editingRecord.checkIn ?? '—'} – {editingRecord.checkOut ?? '—'})
              </span>
              <span className="font-semibold text-violet-700">
                Updated Net: {previewCalculatedHours}
              </span>
            </div>

            <div>
              <label
                htmlFor="corr-status"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Corrected Attendance Status
              </label>
              <select
                id="corr-status"
                value={editStatus}
                onChange={(e) =>
                  handleStatusChangeInModal(e.target.value as AttendanceStatus)
                }
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
              >
                <option value="Present">Present (Checked in before 10:15 AM)</option>
                <option value="Late">Late (Checked in at/after 10:15 AM)</option>
                <option value="Absent">Absent (No check-in)</option>
                <option value="Leave">Leave (Approved leave)</option>
                <option value="Incomplete">Incomplete (Check-in without check-out)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="corr-checkin"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Check-In Time
                </label>
                <input
                  id="corr-checkin"
                  type="time"
                  value={editCheckIn24}
                  disabled={editStatus === 'Absent' || editStatus === 'Leave'}
                  onChange={(e) => {
                    setEditCheckIn24(e.target.value);
                    if (timeError) setTimeError('');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 disabled:bg-slate-100 disabled:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
                />
              </div>

              <div>
                <label
                  htmlFor="corr-checkout"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Check-Out Time
                </label>
                <input
                  id="corr-checkout"
                  type="time"
                  value={editCheckOut24}
                  disabled={
                    editStatus === 'Absent' ||
                    editStatus === 'Leave' ||
                    editStatus === 'Incomplete'
                  }
                  onChange={(e) => {
                    setEditCheckOut24(e.target.value);
                    if (timeError) setTimeError('');
                  }}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 disabled:bg-slate-100 disabled:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
                />
              </div>
            </div>

            {timeError && (
              <p className="text-xs font-semibold text-rose-600">{timeError}</p>
            )}

            <div>
              <label
                htmlFor="corr-reason"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Mandatory Reason for Correction <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="corr-reason"
                rows={3}
                value={editReason}
                onChange={(e) => {
                  setEditReason(e.target.value);
                  if (reasonError) setReasonError('');
                }}
                placeholder="e.g. Employee forgot desktop check-out before 4:00 PM exit; verified with team."
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
                required
              />
              {reasonError && (
                <p className="mt-1.5 text-xs font-semibold text-rose-600">
                  {reasonError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
              >
                Save Correction & Log Audit
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* 4:00 PM IST Email Summary Preview Modal */}
      <Modal
        open={summaryPreviewOpen}
        onClose={() => setSummaryPreviewOpen(false)}
        title="4:00 PM IST Daily Summary Preview"
        subtitle="Frontend preview of the scheduled daily digest email."
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 text-xs">
            <p>
              <span className="font-semibold text-slate-500">To:</span>{' '}
              <span className="font-semibold text-navy-950">
                {dailySummaryRecipient}
              </span>
            </p>
            <p>
              <span className="font-semibold text-slate-500">Schedule:</span>{' '}
              <span className="font-semibold text-navy-950">
                Daily at {formattedDigestTime} IST (Mon–Sat)
              </span>
            </p>
            <p>
              <span className="font-semibold text-slate-500">Subject:</span>{' '}
              <span className="font-semibold text-navy-950">
                [mentorLive Attendance] Daily Office Summary ({todayLabel}) — {OFFICE_CONFIG.locationLabel}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs text-slate-700">
            <p className="font-semibold text-navy-950">
              Hello Nihal, here is today&apos;s attendance summary at {formattedDigestTime} IST:
            </p>
            <ul className="grid grid-cols-2 gap-2">
              <li className="rounded-lg bg-emerald-50 px-3 py-2 font-semibold text-emerald-700">
                Present: {stats.present}
              </li>
              <li className="rounded-lg bg-amber-50 px-3 py-2 font-semibold text-amber-700">
                Late (&ge; 10:15 AM): {stats.late}
              </li>
              <li className="rounded-lg bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                Absent: {stats.absent}
              </li>
              <li className="rounded-lg bg-sky-50 px-3 py-2 font-semibold text-sky-700">
                Approved Leave: {stats.leave}
              </li>
              <li className="rounded-lg bg-violet-50 px-3 py-2 font-semibold text-violet-700">
                Incomplete: {stats.incomplete}
              </li>
              <li className="rounded-lg bg-navy-50 px-3 py-2 font-semibold text-navy-800">
                Audit Corrections: {auditHistory.length}
              </li>
            </ul>
            <p className="text-[11px] text-slate-400">
              Note: Automated email dispatch will run via backend cron once Supabase & mail service are connected.
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setSummaryPreviewOpen(false)}
              className="rounded-xl bg-navy-950 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-900"
            >
              Close Preview
            </button>
          </div>
        </div>
      </Modal>

      {/* Review Regularization Modal */}
      <Modal
        open={Boolean(selectedRegForReview)}
        onClose={() => setSelectedRegForReview(null)}
        title={`Review Attendance Regularization`}
        subtitle={`Request by ${selectedRegForReview?.employee_name || 'Employee'} (${selectedRegForReview?.employee_code || ''})`}
      >
        {selectedRegForReview && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!onReviewRegularization) return;
              setReviewError(null);
              const ok = await onReviewRegularization(
                selectedRegForReview.id,
                reviewDecision,
                reviewNote
              );
              if (ok) {
                setSelectedRegForReview(null);
              }
            }}
            className="space-y-4 p-5 sm:p-6"
          >
            {reviewError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                {reviewError}
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-navy-900">
                  Type:{' '}
                  {selectedRegForReview.regularization_type === 'late_check_in'
                    ? 'Late Check-In'
                    : 'Early Departure'}
                </span>
                <span className="text-slate-400">
                  {selectedRegForReview.created_at ? selectedRegForReview.created_at.slice(0, 10) : 'Today'}
                </span>
              </div>
              <p className="text-slate-500 font-medium mt-1">Employee Reason:</p>
              <p className="font-semibold text-navy-950 text-sm italic">
                &ldquo;{selectedRegForReview.reason}&rdquo;
              </p>
              {selectedRegForReview.proposed_checkout_at && (
                <p className="text-[11px] text-slate-500">
                  Proposed Out Time: {selectedRegForReview.proposed_checkout_at.slice(11, 16)} IST
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Review Decision
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReviewDecision('approved')}
                  className={`rounded-xl border p-3 text-left text-xs font-semibold transition-all ${
                    reviewDecision === 'approved'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-emerald-700 font-bold">
                    <CheckCircle2 className="h-4 w-4" />
                    Approve Request
                  </span>
                  <span className="block text-[11px] font-normal text-slate-500 mt-1">
                    Grant Present status for the shift
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setReviewDecision('rejected')}
                  className={`rounded-xl border p-3 text-left text-xs font-semibold transition-all ${
                    reviewDecision === 'rejected'
                      ? 'border-rose-600 bg-rose-50 text-rose-800 ring-2 ring-rose-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-rose-700 font-bold">
                    <XCircle className="h-4 w-4" />
                    Reject Request
                  </span>
                  <span className="block text-[11px] font-normal text-slate-500 mt-1">
                    Apply configured half-day policy
                  </span>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="review-note"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Review Note (Optional)
              </label>
              <textarea
                id="review-note"
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="e.g. Approved with management exception, or Unexcused late arrival..."
                className="w-full rounded-xl border border-slate-200 p-3 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSelectedRegForReview(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isReviewingRegularization}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm disabled:opacity-50 ${
                  reviewDecision === 'approved'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {isReviewingRegularization && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirm {reviewDecision === 'approved' ? 'Approval' : 'Rejection'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
