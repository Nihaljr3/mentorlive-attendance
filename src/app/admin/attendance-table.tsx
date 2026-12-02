"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { FilterSelect, Pagination, SearchInput, paginate } from "@/components/ui/list-controls";
import { AttendanceBadge, StatusBadge } from "@/components/ui/status-badge";
import { cardClass } from "@/components/ui/styles";
import { IconMapPin, IconUsers } from "@/components/icons";
import { formatMinutes, formatTimeIst } from "@/lib/attendance";
import type { FormAction } from "@/lib/forms";
import { AbsentButton } from "./dashboard-client";

export type OverviewRow = {
  userId: string;
  code: string;
  name: string;
  isAdmin: boolean;
  department: string | null;
  status: string | null;
  firstIn: string | null;
  lastOut: string | null;
  isLate: boolean;
  isEarly: boolean;
  workedMinutes: number | null;
  distance: number | null;
  accuracy: number | null;
  lat: number | null;
  lng: number | null;
};

const PAGE_SIZE = 10;

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "present", label: "Present (in or out)" },
  { value: "in", label: "Checked in now" },
  { value: "out", label: "Checked out" },
  { value: "late", label: "Late arrival" },
  { value: "early", label: "Left early" },
  { value: "pending", label: "Not checked in" },
  { value: "leave", label: "On leave" },
  { value: "absent", label: "Absent" },
];

function matches(r: OverviewRow, f: string): boolean {
  switch (f) {
    case "present":
      return r.status === "incomplete" || r.status === "present" || r.status === "late" || r.status === "on_duty";
    case "in":
      return r.status === "incomplete";
    case "out":
      return r.status === "present" || r.status === "late";
    case "late":
      return r.isLate;
    case "early":
      return r.isEarly;
    case "pending":
      return r.status === "pending";
    case "leave":
      return r.status === "on_leave" || r.status === "half_day_leave";
    case "absent":
      return r.status === "absent";
    default:
      return true;
  }
}

/** Same grouping as the department chart: admins without a department count as "Administration". */
function deptLabel(r: { department: string | null; isAdmin: boolean }): string {
  return r.department ?? (r.isAdmin ? "Administration" : "No department");
}

export function AttendanceTable({
  rows,
  date,
  isToday,
  meId,
  setAbsent,
}: {
  rows: OverviewRow[];
  date: string;
  isToday: boolean;
  meId: string;
  setAbsent: FormAction;
}) {
  const [query, setQuery] = useState("");
  const [dept, setDept] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const departments = useMemo(() => {
    const names = [...new Set(rows.map(deptLabel))].sort();
    return [{ value: "all", label: "All departments" }, ...names.map((n) => ({ value: n, label: n }))];
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)) &&
        (dept === "all" || deptLabel(r) === dept) &&
        matches(r, status),
    );
  }, [rows, query, dept, status]);

  const pg = paginate(filtered, page, PAGE_SIZE);
  const reset = (fn: () => void) => () => {
    fn();
    setPage(1);
  };

  const actions = (r: OverviewRow) => (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {r.lat !== null ? (
        <a
          href={`https://www.google.com/maps?q=${r.lat},${r.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand hover:bg-brand-soft"
          title={`${Math.round(r.distance ?? 0)} m from the office, ±${Math.round(r.accuracy ?? 0)} m`}
        >
          <IconMapPin className="h-4 w-4" /> Map
        </a>
      ) : null}
      {!isToday && r.userId !== meId && (r.status === "pending" || r.status === "absent") ? (
        <AbsentButton action={setAbsent} userId={r.userId} date={date} absent={r.status === "pending"} name={r.name} />
      ) : null}
      <Link href={`/admin/employees/${r.userId}`} className="inline-flex h-9 items-center rounded-lg px-2 text-xs font-semibold text-brand hover:bg-brand-soft">
        View
      </Link>
    </div>
  );

  const flags = (r: OverviewRow) => (
    <>
      {r.isLate && r.status !== "late" ? <StatusBadge tone="warning">Late</StatusBadge> : null}
      {r.isEarly ? <StatusBadge tone="neutral">Left early</StatusBadge> : null}
    </>
  );

  const columns: Column<OverviewRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar name={r.name} />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{r.name}</p>
            {r.isAdmin ? <p className="text-xs text-ink-muted">Administrator</p> : null}
          </div>
        </div>
      ),
    },
    { key: "id", header: "ID", cell: (r) => <span className="font-mono text-xs text-ink-muted">{r.code}</span> },
    { key: "dept", header: "Department", cell: (r) => <span className="text-ink-muted">{deptLabel(r)}</span> },
    { key: "in", header: "Check-in", cell: (r) => formatTimeIst(r.firstIn) },
    { key: "out", header: "Check-out", cell: (r) => formatTimeIst(r.lastOut) },
    { key: "dur", header: "Duration", cell: (r) => formatMinutes(r.workedMinutes) },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          <AttendanceBadge status={r.status} today={isToday} />
          {flags(r)}
        </div>
      ),
    },
    { key: "actions", header: "Actions", align: "right", cell: actions },
  ];

  return (
    <section className={cardClass} aria-labelledby="att-heading">
      <div className="border-b border-line p-4 sm:p-5">
        <h2 id="att-heading" className="text-base font-semibold text-ink">
          Attendance overview
        </h2>
        <p className="mt-0.5 text-sm text-ink-muted">Everyone expected to work on this day.</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search name or ID" label="Search employees" />
          <FilterSelect label="Department" value={dept} onChange={(v) => reset(() => setDept(v))()} options={departments} />
          <FilterSelect label="Status" value={status} onChange={(v) => reset(() => setStatus(v))()} options={STATUS_FILTERS} />
        </div>
      </div>

      <DataTable
        caption="Attendance for the selected day"
        columns={columns}
        rows={pg.rows}
        rowKey={(r) => r.userId}
        empty={<EmptyState icon={<IconUsers />} title="No one matches" description="Try a different search or clear the filters." />}
        renderMobile={(r) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={r.name} />
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{r.name}</p>
                  <p className="truncate text-xs text-ink-muted">
                    {r.code} · {deptLabel(r)}
                  </p>
                </div>
              </div>
              <AttendanceBadge status={r.status} today={isToday} />
            </div>
            <dl className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-ink-muted">Check-in</dt>
                <dd className="font-medium text-ink">{formatTimeIst(r.firstIn)}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Check-out</dt>
                <dd className="font-medium text-ink">{formatTimeIst(r.lastOut)}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Duration</dt>
                <dd className="font-medium text-ink">{formatMinutes(r.workedMinutes)}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1">{flags(r)}</div>
              {actions(r)}
            </div>
          </div>
        )}
      />
      <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={PAGE_SIZE} onPage={setPage} />
    </section>
  );
}
