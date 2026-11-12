import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  BarChart3,
  TrendingUp,
  Clock,
  CheckCircle2,
  CalendarRange,
  Mail,
} from 'lucide-react';
import type { Employee, TodayAttendanceRecord } from '../types/attendance';
import {
  DEPARTMENTS,
  OFFICE_CONFIG,
  createWeeklyAttendanceTrend,
} from '../data/mockData';
import {
  calculateNetWorkingMinutes,
  formatDisplayTimeFrom24h,
  formatIstQuarterLabel,
  formatIstShortMonthYear,
  formatMinutesLabel,
  isSundayInIst,
} from '../utils/attendanceUtils';
import { StatCard } from '../components/ui/StatCard';

interface AttendanceReportsPageProps {
  employees: Employee[];
  attendanceRecords: TodayAttendanceRecord[];
  dailySummaryRecipient: string;
  dailySummaryTimeIst: string;
  onNotify: (title: string, description?: string) => void;
}

export const AttendanceReportsPage: React.FC<AttendanceReportsPageProps> = ({
  employees,
  attendanceRecords,
  dailySummaryRecipient,
  dailySummaryTimeIst,
  onNotify,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [timeframe, setTimeframe] = useState<'week' | 'month' | 'quarter'>('week');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const isSunday = useMemo(() => isSundayInIst(now), [now]);
  const monthLabel = useMemo(() => formatIstShortMonthYear(now), [now]);
  const quarterLabel = useMemo(() => formatIstQuarterLabel(now), [now]);
  const weeklyTrend = useMemo(() => createWeeklyAttendanceTrend(now), [now]);

  const rosterCounts = useMemo(() => {
    const total = employees.length;
    const inactive = employees.filter((e) => e.accountStatus === 'Inactive').length;
    const scheduled = isSunday ? 0 : total - inactive;
    return { total, inactive, scheduled };
  }, [employees, isSunday]);

  const reportMetrics = useMemo(() => {
    const completedRows = attendanceRecords.filter((r) => r.checkIn && r.checkOut);
    const avgNetMinutes =
      completedRows.length > 0
        ? Math.round(
            completedRows.reduce(
              (sum, r) => sum + calculateNetWorkingMinutes(r.checkIn, r.checkOut),
              0
            ) / completedRows.length
          )
        : 291; // 04h 51m baseline when no completed shifts today (e.g. Sunday)

    const weeklyTotals = weeklyTrend.reduce(
      (acc, d) => {
        const dayTotal = d.present + d.late + d.absent + d.leave + d.incomplete;
        return {
          total: acc.total + dayTotal,
          checkedIn: acc.checkedIn + d.present + d.late + d.incomplete,
          onTime: acc.onTime + d.present,
        };
      },
      { total: 0, checkedIn: 0, onTime: 0 }
    );

    const sampleAttendanceRate =
      weeklyTotals.total > 0
        ? `${((weeklyTotals.checkedIn / weeklyTotals.total) * 100).toFixed(1)}%`
        : '0.0%';
    const sampleOnTimeRate =
      weeklyTotals.checkedIn > 0
        ? `${((weeklyTotals.onTime / weeklyTotals.checkedIn) * 100).toFixed(1)}%`
        : '0.0%';

    return {
      avgAttendanceRate: sampleAttendanceRate,
      onTimeRate: sampleOnTimeRate,
      avgNetHoursLabel: formatMinutesLabel(avgNetMinutes),
    };
  }, [attendanceRecords, weeklyTrend]);

  const departmentSummary = useMemo(() => {
    return DEPARTMENTS.map((dept) => {
      const deptEmployees = employees.filter((e) => e.department === dept);
      const deptLogs = attendanceRecords.filter((r) => r.department === dept);
      const checkedInCount = deptLogs.filter((r) => r.checkIn !== null).length;
      const lateCount = deptLogs.filter((r) => r.status === 'Late').length;
      const leaveCount = deptLogs.filter((r) => r.status === 'Leave').length;
      const totalHeadcount = deptEmployees.length;
      const scheduledHeadcount = isSunday
        ? 0
        : deptEmployees.filter((e) => e.accountStatus !== 'Inactive').length;
      const inactiveCount = totalHeadcount - scheduledHeadcount;
      const attendanceRate =
        scheduledHeadcount > 0
          ? Math.min(100, Math.round((checkedInCount / scheduledHeadcount) * 100))
          : 0;

      return {
        department: dept,
        totalHeadcount,
        scheduledHeadcount,
        inactiveCount,
        checkedInCount,
        lateCount,
        leaveCount,
        attendanceRate,
      };
    });
  }, [employees, attendanceRecords, isSunday]);

  const handleExportCsv = () => {
    const header =
      'Employee ID,Employee Name,Department,Location,Check In,Check Out,Net Hours,Status\n';
    const rows = attendanceRecords
      .map(
        (r) =>
          `${r.employeeId},"${r.employeeName}","${r.department}","${r.location}",${r.checkIn ?? '-'},${r.checkOut ?? '-'},"${r.workingHours}",${r.status}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mentorlive-attendance-${timeframe}-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify(
      'Report exported',
      `Downloaded mentorlive-attendance-${timeframe}-report.csv`
    );
  };

  const multiplier = timeframe === 'week' ? 1 : timeframe === 'month' ? 4 : 12;
  const digestTimeDisplay =
    formatDisplayTimeFrom24h(dailySummaryTimeIst) ?? '04:00 PM';

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
            Attendance Reports & Daily Summary
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {OFFICE_CONFIG.locationLabel} · Mon–Sat ({OFFICE_CONFIG.officeTimeShort} IST, 5h net) · Demo Data
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[
              { id: 'week' as const, label: 'This Week' },
              { id: 'month' as const, label: monthLabel },
              { id: 'quarter' as const, label: quarterLabel },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTimeframe(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  timeframe === item.id
                    ? 'bg-white text-navy-950 shadow-sm ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-navy-950'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-900 transition-colors"
          >
            <Download className="h-4 w-4 text-violet-300" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Scheduled Digest Info Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50/60 px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
            <Mail className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-navy-950">
              Scheduled Daily Attendance Digest · {digestTimeDisplay} IST
            </p>
            <p className="text-xs text-slate-600">
              Configured recipient:{' '}
              <span className="font-semibold text-navy-950">
                {dailySummaryRecipient}
              </span>{' '}
              (Automated email delivery activates when backend service is connected)
            </p>
          </div>
        </div>
        <span className="self-start sm:self-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-200">
          Mon–Sat · 4:00 PM IST
        </span>
      </div>

      {/* Report KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Sample Weekly Attendance"
          value={reportMetrics.avgAttendanceRate}
          subtitle="Mon–Sat working schedule (Sample Data)"
          icon={TrendingUp}
          tone="violet"
        />
        <StatCard
          title="On-Time Check-In Rate"
          value={reportMetrics.onTimeRate}
          subtitle="Before 10:15 AM IST cutoff (Sample Data)"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Avg Net Hours (Today)"
          value={reportMetrics.avgNetHoursLabel}
          subtitle="Target: 5h 00m (excl. 1–2 PM lunch)"
          icon={Clock}
          tone="navy"
        />
        <StatCard
          title="Logged Office Shifts"
          value={attendanceRecords.filter((r) => r.checkIn).length * multiplier}
          subtitle={
            isSunday
              ? `Sunday holiday · 0 of ${rosterCounts.total} scheduled`
              : `${rosterCounts.scheduled} scheduled of ${rosterCounts.total} roster (${rosterCounts.inactive} inactive)`
          }
          icon={CalendarRange}
          tone="amber"
        />
      </div>

      {/* Visual Breakdown Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Daily Trend Bars */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-base font-bold text-navy-950">
                Mon–Sat Attendance Trend
              </h3>
              <p className="text-xs text-slate-500">
                Present, late, incomplete, leave, and absent distribution (Sample Data)
              </p>
            </div>
            <BarChart3 className="h-5 w-5 text-violet-600" />
          </div>

          <div className="space-y-4">
            {weeklyTrend.map((item) => {
              const total =
                item.present + item.late + item.absent + item.leave + item.incomplete;
              const safeTotal = total > 0 ? total : 1;
              const presentPct = Math.round((item.present / safeTotal) * 100);
              const latePct = Math.round((item.late / safeTotal) * 100);
              const incompletePct = Math.round((item.incomplete / safeTotal) * 100);
              const leavePct = Math.round((item.leave / safeTotal) * 100);
              const absentPct = Math.max(
                0,
                100 - presentPct - latePct - incompletePct - leavePct
              );

              return (
                <div key={item.day} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    <span className="font-semibold text-navy-950">{item.day}</span>
                    <span className="text-slate-500 tabular-nums">
                      {item.present} present · {item.late} late · {item.leave} leave ·{' '}
                      {item.incomplete} inc · {item.absent} abs
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="bg-navy-800 transition-all"
                      style={{ width: `${presentPct}%` }}
                      title={`Present: ${item.present}`}
                    />
                    <div
                      className="bg-amber-400 transition-all"
                      style={{ width: `${latePct}%` }}
                      title={`Late: ${item.late}`}
                    />
                    <div
                      className="bg-sky-400 transition-all"
                      style={{ width: `${leavePct}%` }}
                      title={`Leave: ${item.leave}`}
                    />
                    <div
                      className="bg-violet-500 transition-all"
                      style={{ width: `${incompletePct}%` }}
                      title={`Incomplete: ${item.incomplete}`}
                    />
                    <div
                      className="bg-rose-400 transition-all"
                      style={{ width: `${absentPct}%` }}
                      title={`Absent: ${item.absent}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-navy-800" /> Present
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Late
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Leave
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-violet-500" /> Incomplete
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Absent
            </span>
          </div>
        </section>

        {/* Department Adherence Table */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card">
          <div className="mb-5">
            <h3 className="text-base font-bold text-navy-950">
              Department Attendance Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              Live headcount coverage at {OFFICE_CONFIG.locationLabel}
            </p>
          </div>

          <div className="space-y-4">
            {departmentSummary.map((dept) => (
              <div
                key={dept.department}
                className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-navy-950">{dept.department}</p>
                    <p className="text-xs text-slate-500">
                      {isSunday
                        ? `0/${dept.totalHeadcount} scheduled (Sunday Holiday)`
                        : `${dept.checkedInCount}/${dept.scheduledHeadcount} checked in · ${dept.lateCount} late · ${dept.leaveCount} leave${dept.inactiveCount > 0 ? ` · ${dept.inactiveCount} inactive` : ''}`}
                    </p>
                  </div>
                  <span className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-bold tabular-nums text-violet-700">
                    {dept.attendanceRate}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-navy-800 to-violet-600 transition-all duration-300"
                    style={{ width: `${dept.attendanceRate}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
