import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  BarChart3,
  TrendingUp,
  Clock,
  CheckCircle2,
  CalendarRange,
  Mail,
  Loader2,
  Filter,
  ShieldCheck,
  Calendar,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import type {
  AttendanceRecordRow,
  AttendanceSettings,
  AttendanceStatus,
  Employee,
  TodayAttendanceRecord,
} from '../types/attendance';
import { DEPARTMENTS } from '../data/mockData';
import {
  POLICY_2_EFFECTIVE_DATE,
  calculateNetWorkingMinutes,
  formatDisplayTimeFrom24h,
  formatIstIsoDate,
  formatIstShortTime,
  formatMinutesLabel,
  isPolicy2Active,
} from '../utils/attendanceUtils';
import {
  fetchAttendanceHistoryRange,
  mapDbStatusToUiStatus,
} from '../utils/attendanceService';
import { StatCard } from '../components/ui/StatCard';
import { StatusBadge } from '../components/ui/StatusBadge';

interface AttendanceReportsPageProps {
  employees: Employee[];
  attendanceRecords: TodayAttendanceRecord[];
  dailySummaryRecipient: string;
  dailySummaryTimeIst: string;
  settings?: AttendanceSettings;
  onNotify: (title: string, description?: string) => void;
}

type DatePreset = 'today' | 'last7' | 'thisMonth' | 'custom';

export const AttendanceReportsPage: React.FC<AttendanceReportsPageProps> = ({
  employees,
  attendanceRecords: _todayRecords,
  dailySummaryRecipient,
  dailySummaryTimeIst,
  settings,
  onNotify,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [datePreset, setDatePreset] = useState<DatePreset>('last7');

  const policyEffectiveDate = settings?.policyEffectiveDate || POLICY_2_EFFECTIVE_DATE;

  // Calculate default range for last 7 days
  const todayIso = useMemo(() => formatIstIsoDate(now), [now]);
  const defaultStartIso = useMemo(() => {
    const d = new Date(now.getTime() - 6 * 86_400_000);
    return formatIstIsoDate(d);
  }, [now]);

  const [startDate, setStartDate] = useState(defaultStartIso);
  const [endDate, setEndDate] = useState(todayIso);

  // Status and department filters
  const [statusFilter, setStatusFilter] = useState<'All' | AttendanceStatus>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');

  // Supabase real attendance rows state
  const [realRows, setRealRows] = useState<AttendanceRecordRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const [refreshIndex, setRefreshIndex] = useState(0);

  // Fetch real attendance records for selected range
  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (!cancelled) {
        setIsLoading(true);
        setLoadError(null);
      }
    });

    void fetchAttendanceHistoryRange(startDate, endDate)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setRealRows(result.data);
        } else {
          setLoadError(result.error);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('Failed to fetch attendance report data.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [startDate, endDate, refreshIndex]);

  // Handle Preset Click
  const handlePresetSelect = (preset: DatePreset) => {
    setDatePreset(preset);
    const today = formatIstIsoDate(now);

    if (preset === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === 'last7') {
      const d = new Date(now.getTime() - 6 * 86_400_000);
      setStartDate(formatIstIsoDate(d));
      setEndDate(today);
    } else if (preset === 'thisMonth') {
      const monthStart = `${today.slice(0, 7)}-01`;
      setStartDate(monthStart);
      setEndDate(today);
    }
  };

  // Map employee info to real attendance rows
  const employeeMap = useMemo(() => {
    const map = new Map<string, Employee>();
    for (const emp of employees) {
      map.set(emp.id, emp);
    }
    return map;
  }, [employees]);

  // Enhanced rows with employee details and policy status
  const enrichedRows = useMemo(() => {
    return realRows.map((row) => {
      // Find employee by user_id or employee_code
      const emp =
        employeeMap.get(row.user_id) ||
        employees.find((e) => e.email && e.email === row.user_id);

      const uiStatus = mapDbStatusToUiStatus(row.status);
      const isP2 = isPolicy2Active(row.attendance_date, policyEffectiveDate);

      const inDate = row.check_in_at ? new Date(row.check_in_at) : null;
      const outDate = row.check_out_at ? new Date(row.check_out_at) : null;

      const checkInStr = inDate ? formatIstShortTime(inDate) : null;
      const checkOutStr = outDate ? formatIstShortTime(outDate) : null;

      let workingHoursLabel = '—';
      if (inDate && outDate) {
        const netMins = calculateNetWorkingMinutes(checkInStr, checkOutStr);
        workingHoursLabel = formatMinutesLabel(netMins);
      } else if (inDate && !outDate) {
        workingHoursLabel = 'Incomplete';
      }

      return {
        ...row,
        employeeCode: emp?.id || 'EM',
        employeeName: emp?.name || 'Employee',
        department: emp?.department || 'Engineering',
        role: emp?.role || 'Staff',
        uiStatus,
        isPolicy2: isP2,
        checkInFormatted: checkInStr,
        checkOutFormatted: checkOutStr,
        workingHours: workingHoursLabel,
      };
    });
  }, [realRows, employeeMap, employees, policyEffectiveDate]);

  // Filtered rows for display
  const filteredRows = useMemo(() => {
    return enrichedRows.filter((r) => {
      const matchesStatus =
        statusFilter === 'All' || r.uiStatus === statusFilter;
      const matchesDept =
        departmentFilter === 'All' || r.department === departmentFilter;
      return matchesStatus && matchesDept;
    });
  }, [enrichedRows, statusFilter, departmentFilter]);

  // Aggregate Metrics from real data
  const realMetrics = useMemo(() => {
    const totalRecords = enrichedRows.length;
    const presentCount = enrichedRows.filter((r) => r.uiStatus === 'Present').length;
    const lateCount = enrichedRows.filter((r) => r.uiStatus === 'Late').length;
    const halfDayCount = enrichedRows.filter((r) => r.uiStatus === 'Half Day').length;
    const incompleteCount = enrichedRows.filter((r) => r.uiStatus === 'Incomplete').length;

    const checkedInTotal = presentCount + lateCount + halfDayCount + incompleteCount;
    const attendanceRate =
      totalRecords > 0
        ? `${(((presentCount + lateCount + halfDayCount) / totalRecords) * 100).toFixed(1)}%`
        : '0.0%';

    const onTimeRate =
      checkedInTotal > 0
        ? `${((presentCount / checkedInTotal) * 100).toFixed(1)}%`
        : '0.0%';

    return {
      totalRecords,
      presentCount,
      lateCount,
      halfDayCount,
      incompleteCount,
      attendanceRate,
      onTimeRate,
    };
  }, [enrichedRows]);

  // Department Attendance Breakdown from real data
  const departmentStats = useMemo(() => {
    return DEPARTMENTS.map((dept) => {
      const deptEmployees = employees.filter((e) => e.department === dept);
      const deptRows = enrichedRows.filter((r) => r.department === dept);
      const present = deptRows.filter((r) => r.uiStatus === 'Present').length;
      const late = deptRows.filter((r) => r.uiStatus === 'Late').length;
      const halfDay = deptRows.filter((r) => r.uiStatus === 'Half Day').length;
      const incomplete = deptRows.filter((r) => r.uiStatus === 'Incomplete').length;
      const total = deptRows.length;

      const rate =
        total > 0
          ? Math.round(((present + late + halfDay) / total) * 100)
          : 0;

      return {
        department: dept,
        totalHeadcount: deptEmployees.length,
        totalLogs: total,
        present,
        late,
        halfDay,
        incomplete,
        attendanceRate: rate,
      };
    });
  }, [employees, enrichedRows]);

  // Export to CSV using real Supabase data
  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Employee ID',
      'Employee Name',
      'Department',
      'Role',
      'Check In',
      'Check Out',
      'Duration',
      'Status',
      'Policy Version',
    ];

    const rows = filteredRows.map((r) => [
      r.attendance_date,
      `"${r.employeeCode}"`,
      `"${r.employeeName}"`,
      `"${r.department}"`,
      `"${r.role}"`,
      r.checkInFormatted ?? '—',
      r.checkOutFormatted ?? '—',
      `"${r.workingHours}"`,
      r.uiStatus,
      r.isPolicy2 ? 'Policy 2.0 (7h Elapsed)' : 'Legacy (10:15 Cutoff)',
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `mentorlive-attendance-report-${startDate}-to-${endDate}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onNotify(
      'Report exported',
      `Downloaded report for ${startDate} to ${endDate} (${filteredRows.length} records)`
    );
  };

  const digestTimeDisplay =
    formatDisplayTimeFrom24h(dailySummaryTimeIst) ?? '04:00 PM';

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
            Attendance Reports &amp; Analytics
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Real Supabase attendance records · Policy 2.0 effective from {policyEffectiveDate}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => handlePresetSelect('today')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                datePreset === 'today'
                  ? 'bg-white text-navy-950 shadow-sm ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-navy-950'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => handlePresetSelect('last7')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                datePreset === 'last7'
                  ? 'bg-white text-navy-950 shadow-sm ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-navy-950'
              }`}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => handlePresetSelect('thisMonth')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                datePreset === 'thisMonth'
                  ? 'bg-white text-navy-950 shadow-sm ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-navy-950'
              }`}
            >
              This Month
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-900 transition-colors disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-violet-300" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Date Range Selection Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-card flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Calendar className="h-4 w-4 text-violet-600" />
            <span>Date Range:</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => {
                setDatePreset('custom');
                setStartDate(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-navy-950 focus:border-violet-500 focus:outline-none"
            />
            <span className="text-slate-400 text-xs">to</span>
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => {
                setDatePreset('custom');
                setEndDate(e.target.value);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-navy-950 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setRefreshIndex((prev) => prev + 1)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin text-violet-600' : ''}`} />
            <span>Update</span>
          </button>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-violet-600" />
            <span>Policy 2.0 starts: <strong className="text-navy-900">{policyEffectiveDate}</strong></span>
          </div>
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
              Daily Attendance Digest · {digestTimeDisplay} IST
            </p>
            <p className="text-xs text-slate-600">
              Configured recipient:{' '}
              <span className="font-semibold text-navy-950">{dailySummaryRecipient}</span>
            </p>
          </div>
        </div>
        <span className="self-start sm:self-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-200">
          Mon–Sat · {digestTimeDisplay} IST
        </span>
      </div>

      {/* Real Data KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Attendance Rate"
          value={realMetrics.attendanceRate}
          subtitle={`Based on ${realMetrics.totalRecords} logged records`}
          icon={TrendingUp}
          tone="violet"
        />
        <StatCard
          title="On-Time Rate"
          value={realMetrics.onTimeRate}
          subtitle={`${realMetrics.presentCount} on-time shifts recorded`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Late Arrivals"
          value={realMetrics.lateCount}
          subtitle={`${realMetrics.lateCount} shifts marked Late`}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Half Days / Incomplete"
          value={`${realMetrics.halfDayCount} / ${realMetrics.incompleteCount}`}
          subtitle="Half day shifts / incomplete shifts"
          icon={CalendarRange}
          tone="rose"
        />
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Department Breakdown Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-navy-950">
              Department Attendance Summary
            </h3>
            <p className="text-xs text-slate-500">
              Breakdown across departments for {startDate} to {endDate}
            </p>
          </div>
          <BarChart3 className="h-5 w-5 text-violet-600" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {departmentStats.map((dept) => (
            <div
              key={dept.department}
              className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 space-y-2"
            >
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-navy-950">{dept.department}</span>
                <span className="rounded-lg bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800">
                  {dept.attendanceRate}%
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {dept.present} Present · {dept.late} Late · {dept.halfDay} Half Day · {dept.incomplete} Incomplete
              </p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-navy-800 to-violet-600 transition-all duration-300"
                  style={{ width: `${dept.attendanceRate}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Real Attendance Records Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-navy-950">
                Attendance Log Records ({startDate} to {endDate})
              </h3>
              <p className="text-xs text-slate-500">
                Showing {filteredRows.length} real records from Supabase
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-slate-400 hidden sm:block mr-1" />
              {(['All', 'Present', 'Late', 'Half Day', 'Incomplete'] as const).map(
                (status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      statusFilter === status
                        ? 'bg-navy-950 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {status}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-navy-900 focus:border-violet-500 focus:outline-none sm:w-56"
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

        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-violet-600" />
            <p className="text-xs text-slate-500">Loading attendance records from Supabase...</p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No attendance records match the selected date range and filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3.5">Date</th>
                  <th className="px-6 py-3.5">Employee</th>
                  <th className="px-6 py-3.5">Department</th>
                  <th className="px-6 py-3.5">Check In</th>
                  <th className="px-6 py-3.5">Check Out</th>
                  <th className="px-6 py-3.5">Duration</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5">Policy Version</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold text-navy-950">
                      {row.attendance_date}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="font-semibold text-navy-950 text-xs">
                        {row.employeeName}
                      </p>
                      <p className="text-[11px] text-slate-400">{row.employeeCode}</p>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-600">
                      {row.department}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-medium text-slate-700">
                      {row.checkInFormatted ?? '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-medium text-slate-700">
                      {row.checkOutFormatted ?? '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold text-navy-900">
                      {row.workingHours}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <StatusBadge status={row.uiStatus} />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs">
                      {row.isPolicy2 ? (
                        <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 border border-violet-100">
                          <ShieldCheck className="h-3 w-3" />
                          <span>Policy 2.0 (7h)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          Legacy (10:15)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
