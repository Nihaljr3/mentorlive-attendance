import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Check,
  X,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import type { LeaveRequest, LeaveStatus } from '../types/attendance';
import { formatIstMonthYear } from '../utils/attendanceUtils';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StatCard } from '../components/ui/StatCard';

interface LeaveManagementPageProps {
  leaveRequests: LeaveRequest[];
  onUpdateLeaveStatus: (requestId: string, nextStatus: LeaveStatus) => void;
}

export const LeaveManagementPage: React.FC<LeaveManagementPageProps> = ({
  leaveRequests,
  onUpdateLeaveStatus,
}) => {
  const [currentMonthYear] = useState(() => formatIstMonthYear(new Date()));
  const [statusFilter, setStatusFilter] = useState<'All' | LeaveStatus>('All');

  const stats = useMemo(
    () => ({
      total: leaveRequests.length,
      pending: leaveRequests.filter((r) => r.status === 'Pending').length,
      approved: leaveRequests.filter((r) => r.status === 'Approved').length,
      declined: leaveRequests.filter((r) => r.status === 'Declined').length,
    }),
    [leaveRequests]
  );

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'All') return leaveRequests;
    return leaveRequests.filter((req) => req.status === statusFilter);
  }, [leaveRequests, statusFilter]);

  const getInitials = (name: string) =>
    name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
          Leave Management
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Approve or decline employee leave requests (approved leaves mark attendance as Leave) · Demo Data
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Requests"
          value={stats.total}
          subtitle={`${currentMonthYear} queue · Sample Data`}
          icon={CalendarCheck2}
          tone="navy"
          active={statusFilter === 'All'}
          onClick={() => setStatusFilter('All')}
        />
        <StatCard
          title="Pending Review"
          value={stats.pending}
          subtitle="Awaiting admin approval"
          icon={Clock}
          tone="amber"
          active={statusFilter === 'Pending'}
          onClick={() => setStatusFilter('Pending')}
        />
        <StatCard
          title="Approved"
          value={stats.approved}
          subtitle="Marked as Leave status"
          icon={CheckCircle2}
          tone="emerald"
          active={statusFilter === 'Approved'}
          onClick={() => setStatusFilter('Approved')}
        />
        <StatCard
          title="Declined"
          value={stats.declined}
          subtitle="Closed requests"
          icon={XCircle}
          tone="rose"
          active={statusFilter === 'Declined'}
          onClick={() => setStatusFilter('Declined')}
        />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-base font-bold text-navy-950">
              Leave Requests Queue
            </h3>
            <p className="text-xs text-slate-500">
              Showing {filteredRequests.length} request(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Pending', 'Approved', 'Declined'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === tab
                    ? 'bg-navy-950 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredRequests.map((req) => (
            <div
              key={req.id}
              className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 p-5 sm:px-6 hover:bg-slate-50/50 transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${req.avatarColor}`}
                >
                  {getInitials(req.employeeName)}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-navy-950">
                      {req.employeeName}
                    </p>
                    <span className="rounded bg-navy-50 px-2 py-0.5 text-[11px] font-bold text-navy-800">
                      {req.employeeId}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      · {req.department}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-violet-700">
                    {req.leaveType} · {req.startDate}
                    {req.endDate !== req.startDate ? ` → ${req.endDate}` : ''} ({req.days}{' '}
                    {req.days === 1 ? 'day' : 'days'})
                  </p>
                  <p className="text-xs text-slate-500">Reason: {req.reason}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
                <StatusBadge status={req.status} size="md" />

                {req.status === 'Pending' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateLeaveStatus(req.id, 'Declined')}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateLeaveStatus(req.id, 'Approved')}
                      className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 transition-colors"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">
                    Submitted {req.submittedAt}
                  </span>
                )}
              </div>
            </div>
          ))}

          {filteredRequests.length === 0 && (
            <div className="p-10 text-center text-sm text-slate-500">
              No leave requests in this category.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
