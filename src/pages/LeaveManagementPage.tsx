import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Check,
  X,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  AlertCircle,
  Info,
  Loader2,
  Ban,
} from 'lucide-react';
import type { LeaveRequest, LeaveStatus } from '../types/attendance';
import { DEPARTMENTS } from '../data/mockData';
import { formatIstMonthYear } from '../utils/attendanceUtils';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StatCard } from '../components/ui/StatCard';
import { Modal } from '../components/ui/Modal';

interface LeaveManagementPageProps {
  leaveRequests: LeaveRequest[];
  isLoading?: boolean;
  isReviewing?: boolean;
  onReviewLeave?: (
    requestId: string,
    decision: 'approved' | 'rejected',
    adminComment?: string
  ) => Promise<boolean>;
  onRefreshLeaves?: () => Promise<void>;
  onRefresh?: () => Promise<void>;
  onUpdateLeaveStatus?: (requestId: string, nextStatus: LeaveStatus) => void;
}

export const LeaveManagementPage: React.FC<LeaveManagementPageProps> = ({
  leaveRequests,
  isLoading = false,
  isReviewing = false,
  onReviewLeave,
  onRefreshLeaves,
  onRefresh,
  onUpdateLeaveStatus,
}) => {
  const effectiveRefresh = onRefreshLeaves ?? onRefresh;
  const [currentMonthYear] = useState(() => formatIstMonthYear(new Date()));
  const [statusFilter, setStatusFilter] = useState<'All' | LeaveStatus>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');

  // Modal Review States
  const [reviewingRequest, setReviewingRequest] = useState<LeaveRequest | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'approved' | 'rejected'>('approved');
  const [adminComment, setAdminComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Details Modal State
  const [inspectRequest, setInspectRequest] = useState<LeaveRequest | null>(null);

  const stats = useMemo(
    () => ({
      total: leaveRequests.length,
      pending: leaveRequests.filter((r) => r.status === 'Pending').length,
      approved: leaveRequests.filter((r) => r.status === 'Approved').length,
      rejected: leaveRequests.filter((r) => r.status === 'Rejected').length,
      cancelled: leaveRequests.filter((r) => r.status === 'Cancelled').length,
    }),
    [leaveRequests]
  );

  const filteredRequests = useMemo(() => {
    return leaveRequests.filter((req) => {
      // Status filter
      if (statusFilter !== 'All' && req.status !== statusFilter) {
        return false;
      }

      // Department filter
      if (departmentFilter !== 'All' && req.department !== departmentFilter) {
        return false;
      }

      // Search query filter (name, employeeId, reason)
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesName = req.employeeName.toLowerCase().includes(q);
        const matchesId = req.employeeId.toLowerCase().includes(q);
        const matchesReason = req.reason.toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesReason) {
          return false;
        }
      }

      // Date range filter
      if (filterStartDate && req.endDate < filterStartDate) {
        return false;
      }
      if (filterEndDate && req.startDate > filterEndDate) {
        return false;
      }

      return true;
    });
  }, [
    leaveRequests,
    statusFilter,
    departmentFilter,
    searchQuery,
    filterStartDate,
    filterEndDate,
  ]);

  const getInitials = (name: string) =>
    name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

  const handleOpenReviewModal = (
    req: LeaveRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setReviewingRequest(req);
    setReviewDecision(decision);
    setAdminComment('');
    setReviewError(null);
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingRequest || isReviewing) return;

    const trimmedComment = adminComment.trim();
    if (reviewDecision === 'rejected' && trimmedComment.length < 4) {
      setReviewError('A mandatory rejection reason of at least 4 characters is required.');
      return;
    }

    setReviewError(null);
    if (onReviewLeave) {
      const success = await onReviewLeave(
        reviewingRequest.id,
        reviewDecision,
        trimmedComment || undefined
      );

      if (success) {
        setReviewingRequest(null);
        setAdminComment('');
      }
    } else if (onUpdateLeaveStatus) {
      onUpdateLeaveStatus(
        reviewingRequest.id,
        reviewDecision === 'approved' ? 'Approved' : 'Rejected'
      );
      setReviewingRequest(null);
      setAdminComment('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
            Leave Management
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Review, approve, or reject employee leave requests and monitor workforce leave balances
          </p>
        </div>

        {effectiveRefresh && (
          <button
            type="button"
            onClick={() => void effectiveRefresh()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-violet-600' : ''}`} />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          title="Total Requests"
          value={stats.total}
          subtitle={`${currentMonthYear} queue`}
          icon={CalendarCheck2}
          tone="navy"
          active={statusFilter === 'All'}
          onClick={() => setStatusFilter('All')}
        />
        <StatCard
          title="Pending Review"
          value={stats.pending}
          subtitle="Awaiting admin review"
          icon={Clock}
          tone="amber"
          active={statusFilter === 'Pending'}
          onClick={() => setStatusFilter('Pending')}
        />
        <StatCard
          title="Approved"
          value={stats.approved}
          subtitle="Attendance marked as Leave"
          icon={CheckCircle2}
          tone="emerald"
          active={statusFilter === 'Approved'}
          onClick={() => setStatusFilter('Approved')}
        />
        <StatCard
          title="Rejected"
          value={stats.rejected}
          subtitle="Declined by administrator"
          icon={XCircle}
          tone="rose"
          active={statusFilter === 'Rejected'}
          onClick={() => setStatusFilter('Rejected')}
        />
        <StatCard
          title="Cancelled"
          value={stats.cancelled}
          subtitle="Withdrawn by employee"
          icon={Ban}
          tone="navy"
          active={statusFilter === 'Cancelled'}
          onClick={() => setStatusFilter('Cancelled')}
        />
      </div>

      {/* Main Table & Filter Container */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        {/* Filter Bar */}
        <div className="border-b border-slate-100 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-navy-950">
                Leave Requests Queue
              </h3>
              <p className="text-xs text-slate-500">
                Showing {filteredRequests.length} of {leaveRequests.length} total request(s)
              </p>
            </div>

            {/* Status Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Pending', 'Approved', 'Rejected', 'Cancelled'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab as any)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === tab
                      ? 'bg-navy-950 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {tab}
                  {tab === 'Pending' && stats.pending > 0 && (
                    <span className="ml-1.5 rounded-full bg-amber-400/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-700">
                      {stats.pending}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Search & Secondary Filters Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-2">
            {/* Search Input */}
            <div className="lg:col-span-4 relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search employee name, code, or reason..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 py-2 text-xs font-medium text-navy-950 placeholder:text-slate-400 focus:border-[#54258B] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Department Dropdown */}
            <div className="lg:col-span-3">
              <select
                aria-label="Filter by department"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-semibold text-navy-950 focus:border-[#54258B] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
              >
                <option value="All">All Departments</option>
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            {/* Date Range Inputs */}
            <div className="lg:col-span-5 flex items-center gap-2">
              <div className="flex-1">
                <input
                  type="date"
                  aria-label="Filter start date"
                  value={filterStartDate}
                  onChange={(e) => setFilterStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs text-navy-950 focus:border-[#54258B] focus:bg-white focus:outline-none"
                />
              </div>
              <span className="text-xs text-slate-400">to</span>
              <div className="flex-1">
                <input
                  type="date"
                  aria-label="Filter end date"
                  value={filterEndDate}
                  onChange={(e) => setFilterEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs text-navy-950 focus:border-[#54258B] focus:bg-white focus:outline-none"
                />
              </div>
              {(filterStartDate || filterEndDate || departmentFilter !== 'All') && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterStartDate('');
                    setFilterEndDate('');
                    setDepartmentFilter('All');
                  }}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
                  title="Clear extra filters"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Requests List */}
        <div className="divide-y divide-slate-100">
          {isLoading ? (
            <div className="py-16 text-center text-sm text-slate-500 flex flex-col items-center justify-center gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-violet-600" />
              <span>Loading live leave records...</span>
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              <CalendarCheck2 className="mx-auto h-8 w-8 text-slate-300 mb-2" />
              <p className="font-semibold text-slate-700">No leave requests found</p>
              <p className="text-xs text-slate-400 mt-1">
                {leaveRequests.length === 0
                  ? 'No employee leave requests have been submitted yet.'
                  : 'Try adjusting your search terms or status filters above.'}
              </p>
            </div>
          ) : (
            filteredRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-5 sm:px-6 hover:bg-slate-50/50 transition-colors"
              >
                {/* Employee and Request Info */}
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm ${req.avatarColor || 'bg-violet-600'}`}
                  >
                    {getInitials(req.employeeName || 'EM')}
                  </div>
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-navy-950">
                        {req.employeeName || 'Employee'}
                      </p>
                      {req.employeeId && (
                        <span className="rounded bg-navy-50 px-2 py-0.5 text-[11px] font-bold text-navy-800">
                          {req.employeeId}
                        </span>
                      )}
                      <span className="text-xs font-medium text-slate-500">
                        · {req.department}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="text-xs font-semibold text-violet-700">
                        {req.leaveType}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="text-xs font-medium text-slate-600">
                        {req.startDate} {req.endDate !== req.startDate ? `→ ${req.endDate}` : ''}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {req.days} {req.days === 1 ? 'working day' : 'working days'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2 pt-0.5" title={req.reason}>
                      <span className="font-semibold text-slate-500">Reason:</span> {req.reason}
                    </p>

                    {req.adminComment && (
                      <p className="text-xs text-slate-500 italic pt-0.5">
                        <span className="font-semibold text-slate-600 not-italic">Admin Note:</span>{' '}
                        {req.adminComment}
                      </p>
                    )}
                  </div>
                </div>

                {/* Status and Action Buttons */}
                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
                  <StatusBadge status={req.status} size="md" />

                  {req.status === 'Pending' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenReviewModal(req, 'rejected')}
                        disabled={isReviewing}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer select-none"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenReviewModal(req, 'approved')}
                        disabled={isReviewing}
                        className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-violet-700 transition-colors cursor-pointer select-none"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setInspectRequest(req)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <Info className="h-3 w-3" />
                      <span>Audit Details</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Review Modal (Approve or Reject with Mandatory Reason) */}
      <Modal
        open={Boolean(reviewingRequest)}
        onClose={() => {
          if (!isReviewing) setReviewingRequest(null);
        }}
        title={reviewDecision === 'approved' ? 'Approve Leave Request' : 'Reject Leave Request'}
        subtitle={
          reviewDecision === 'approved'
            ? 'Approved leave will automatically mark attendance as Leave for the requested working days.'
            : 'Provide a mandatory reason for rejecting this employee leave request.'
        }
      >
        {reviewingRequest && (
          <form onSubmit={handleConfirmReview} className="space-y-4 p-5 sm:p-6">
            {reviewError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{reviewError}</span>
              </div>
            )}

            {/* Request Summary Card */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-navy-950 text-sm">
                  {reviewingRequest.employeeName} ({reviewingRequest.employeeId})
                </span>
                <span className="font-semibold text-violet-700">
                  {reviewingRequest.leaveType}
                </span>
              </div>
              <div className="text-slate-600">
                <span>Dates: </span>
                <strong className="text-navy-900">
                  {reviewingRequest.startDate} → {reviewingRequest.endDate}
                </strong>
                <span className="ml-2 font-medium text-slate-500">
                  ({reviewingRequest.days} working {reviewingRequest.days === 1 ? 'day' : 'days'})
                </span>
              </div>
              <div className="text-slate-600">
                <span className="font-medium text-slate-500">Employee Reason:</span>{' '}
                {reviewingRequest.reason}
              </div>
            </div>

            {/* Admin Comment Input */}
            <div>
              <label
                htmlFor="admin-comment"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                {reviewDecision === 'rejected'
                  ? 'Rejection Reason (Required)'
                  : 'Review Note / Comment (Optional)'}
              </label>
              <textarea
                id="admin-comment"
                rows={3}
                required={reviewDecision === 'rejected'}
                value={adminComment}
                onChange={(e) => setAdminComment(e.target.value)}
                placeholder={
                  reviewDecision === 'rejected'
                    ? 'Explain why this leave request cannot be approved (minimum 4 characters)...'
                    : 'Optional note for employee record...'
                }
                className="w-full rounded-xl border border-slate-200 p-3 text-xs sm:text-sm text-navy-950 placeholder:text-slate-400 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10"
              />
              {reviewDecision === 'rejected' && (
                <p className="mt-1 text-right text-[11px] text-slate-400">
                  {adminComment.trim().length} / 4 minimum characters
                </p>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReviewingRequest(null)}
                disabled={isReviewing}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isReviewing || (reviewDecision === 'rejected' && adminComment.trim().length < 4)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all disabled:opacity-50 ${
                  reviewDecision === 'approved'
                    ? 'bg-violet-600 hover:bg-violet-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {isReviewing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {reviewDecision === 'approved' ? 'Confirm Approval' : 'Confirm Rejection'}
                </span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Details & Audit Modal */}
      <Modal
        open={Boolean(inspectRequest)}
        onClose={() => setInspectRequest(null)}
        title="Leave Request Audit Details"
        subtitle="Full immutable record and administrator decision history."
      >
        {inspectRequest && (
          <div className="p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-sm font-bold text-navy-950">
                  {inspectRequest.employeeName}
                </p>
                <p className="text-slate-500 font-mono text-[11px]">
                  ID: {inspectRequest.employeeId || '—'} · {inspectRequest.department}
                </p>
              </div>
              <StatusBadge status={inspectRequest.status} size="md" />
            </div>

            <div className="grid grid-cols-2 gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-slate-400 font-medium">Leave Category</span>
                <p className="font-semibold text-navy-950 text-sm mt-0.5">
                  {inspectRequest.leaveType}
                </p>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Working Days</span>
                <p className="font-semibold text-navy-950 text-sm mt-0.5">
                  {inspectRequest.days} {inspectRequest.days === 1 ? 'day' : 'days'}
                </p>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Start Date</span>
                <p className="font-semibold text-navy-950 mt-0.5">
                  {inspectRequest.startDate}
                </p>
              </div>
              <div>
                <span className="text-slate-400 font-medium">End Date</span>
                <p className="font-semibold text-navy-950 mt-0.5">
                  {inspectRequest.endDate}
                </p>
              </div>
            </div>

            <div className="border-b border-slate-100 pb-3 space-y-1">
              <span className="text-slate-400 font-medium">Employee Reason</span>
              <p className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                {inspectRequest.reason}
              </p>
            </div>

            {inspectRequest.adminComment && (
              <div className="border-b border-slate-100 pb-3 space-y-1">
                <span className="text-slate-400 font-medium">Administrator Comment</span>
                <p className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  {inspectRequest.adminComment}
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-slate-500 pt-1 text-[11px]">
              <div>
                <span>Submitted: </span>
                <strong className="text-slate-700">
                  {inspectRequest.submittedAt ? inspectRequest.submittedAt.slice(0, 16).replace('T', ' ') : '—'}
                </strong>
              </div>
              <div>
                <span>Reviewed: </span>
                <strong className="text-slate-700">
                  {inspectRequest.reviewedAt ? inspectRequest.reviewedAt.slice(0, 16).replace('T', ' ') : 'Pending'}
                </strong>
              </div>
            </div>

            <div className="pt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectRequest(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
