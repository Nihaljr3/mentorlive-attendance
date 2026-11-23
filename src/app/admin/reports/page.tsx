import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { todayIst } from "@/lib/dates";
import { ATTENDANCE_STATUSES, LEAVE_STATUSES, REPORTS, filtersToQuery, parseFilters } from "@/lib/reports/filters";
import { buildReport, type Cell } from "@/lib/reports/build";
import { STATUS_LABEL, type DayStatus } from "@/lib/attendance";
import { PageHeader } from "@/components/ui/page-header";
import { LinkTabs } from "@/components/ui/tabs";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { RequestBadge, StatusBadge, type Tone } from "@/components/ui/status-badge";
import { buttonPrimary, buttonSecondary, cardClass, inputClass, labelClass } from "@/components/ui/styles";
import { IconDownload, IconInfo } from "@/components/icons";

export const metadata: Metadata = { title: "Reports · MENTORLIVE Attendance" };

const STATUS_TONES: Record<string, Tone> = {
  Present: "success",
  Late: "warning",
  Pending: "warning",
  Incomplete: "warning",
  Absent: "danger",
  "On leave": "info",
  "Half-day leave": "info",
  Holiday: "neutral",
  "Weekly off": "neutral",
  "Not checked in yet": "neutral",
};

function cellView(header: string, value: Cell) {
  if (value === null || value === "") return <span className="text-ink-muted">—</span>;
  if (header === "Status" && typeof value === "string") {
    const lower = value.toLowerCase();
    if (["approved", "rejected", "pending", "cancelled"].includes(lower) && value === lower) return <RequestBadge status={lower} />;
    return <StatusBadge tone={STATUS_TONES[value] ?? "neutral"}>{value}</StatusBadge>;
  }
  if ((header === "Late" || header === "Left early") && value === "Yes") return <StatusBadge tone={header === "Late" ? "warning" : "neutral"}>{header}</StatusBadge>;
  // Codes and dates should never break across lines.
  if (header === "Code" || /date|^day$/i.test(header)) return <span className="whitespace-nowrap">{value}</span>;
  return <>{value}</>;
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const today = todayIst();
  const f = parseFilters(await searchParams, today);
  const supabase = await createClient();
  const [{ data: departments }, { data: people }, report] = await Promise.all([
    supabase.from("departments").select("id, name").order("name"),
    supabase.from("profiles").select("id, full_name, employee_code").order("employee_code"),
    buildReport(f),
  ]);
  const sheet = report.sheets[0];
  const statuses = f.report === "leave" ? LEAVE_STATUSES : ATTENDANCE_STATUSES;
  const showStatus = f.report === "daily" || f.report === "leave";
  const exportHref = `/admin/reports/export?${filtersToQuery(f)}`;

  const rowIndex = new Map(sheet.rows.map((r, i) => [r, i] as const));
  const columns: Column<Cell[]>[] = sheet.columns.map((h, i) => ({
    key: `${i}-${h}`,
    header: h,
    align: sheet.rows.some((r) => typeof r[i] === "number") && h !== "Status" ? "right" : "left",
    cell: (r) => cellView(h, r[i]),
  }));

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Every figure comes from the same attendance records as the Overview."
        actions={
          <a href={exportHref} className={buttonPrimary}>
            <IconDownload className="h-4 w-4" /> Download Excel
          </a>
        }
      />

      <LinkTabs
        label="Report type"
        active={f.report}
        items={REPORTS.map((r) => ({ key: r.key, label: r.label, href: `/admin/reports?${filtersToQuery({ ...f, report: r.key, status: null })}` }))}
      />

      <form method="get" className={`${cardClass} mb-6 p-4 sm:p-5`} aria-label="Report filters">
        <input type="hidden" name="r" value={f.report} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {f.report === "daily" ? (
            <div>
              <label className={labelClass} htmlFor="rf-date">
                Date
              </label>
              <input id="rf-date" type="date" name="date" defaultValue={f.date} max={today} className={`${inputClass} mt-1`} />
            </div>
          ) : f.report === "monthly" || f.report === "payroll" ? (
            <div>
              <label className={labelClass} htmlFor="rf-month">
                Month
              </label>
              <input id="rf-month" type="month" name="month" defaultValue={f.month} max={today.slice(0, 7)} className={`${inputClass} mt-1`} />
            </div>
          ) : (
            <>
              <div>
                <label className={labelClass} htmlFor="rf-from">
                  From
                </label>
                <input id="rf-from" type="date" name="from" defaultValue={f.from} className={`${inputClass} mt-1`} />
              </div>
              <div>
                <label className={labelClass} htmlFor="rf-to">
                  To
                </label>
                <input id="rf-to" type="date" name="to" defaultValue={f.to} className={`${inputClass} mt-1`} />
              </div>
            </>
          )}
          <div>
            <label className={labelClass} htmlFor="rf-dept">
              Department
            </label>
            <select id="rf-dept" name="dept" defaultValue={f.dept ?? ""} className={`${inputClass} mt-1`}>
              <option value="">All departments</option>
              {(departments ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="rf-user">
              Employee
            </label>
            <select id="rf-user" name="user" defaultValue={f.user ?? ""} className={`${inputClass} mt-1`}>
              <option value="">Everyone</option>
              {(people ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.employee_code} · {p.full_name}
                </option>
              ))}
            </select>
          </div>
          {showStatus ? (
            <div>
              <label className={labelClass} htmlFor="rf-status">
                Status
              </label>
              <select id="rf-status" name="status" defaultValue={f.status ?? ""} className={`${inputClass} mt-1`}>
                <option value="">Any status</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s as DayStatus] ?? s[0].toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-4">
          <label className="inline-flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" name="admins" value="0" defaultChecked={f.hideAdmins} className="h-4 w-4 accent-[#512b81]" />
            Hide administrators
          </label>
          <div className="ml-auto flex flex-wrap gap-2">
            <button type="submit" className={buttonSecondary}>
              Apply filters
            </button>
          </div>
        </div>
      </form>

      <section className={`${cardClass} overflow-hidden`} aria-labelledby="report-heading">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-4 sm:p-5">
          <div className="min-w-0">
            <h2 id="report-heading" className="text-base font-semibold text-ink">
              {report.title}
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              {report.period} · {report.filterText}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge tone="info">
              {sheet.rows.length} {sheet.rows.length === 1 ? "row" : "rows"}
            </StatusBadge>
          </div>
        </div>

        {report.notes.length ? (
          <div className="space-y-1.5 border-b border-line bg-brand-soft/50 px-4 py-3 sm:px-5">
            {report.notes.map((n) => (
              <p key={n} className="flex items-start gap-2 text-sm text-ink">
                <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> {n}
              </p>
            ))}
          </div>
        ) : null}

        <DataTable
          caption={report.title}
          columns={columns}
          rows={sheet.rows}
          rowKey={(r) => String(rowIndex.get(r))}
          empty={<EmptyState title="No rows for these filters" description="Change the date, department or status and apply again." />}
          renderMobile={(r) => (
            <div>
              <p className="font-medium text-ink">
                {r.slice(0, 2).filter((v) => v !== null && v !== "").join(" · ") || "—"}
              </p>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {sheet.columns.slice(2).map((h, i) => (
                  <div key={h + i} className="min-w-0">
                    <dt className="text-ink-muted">{h}</dt>
                    <dd className="break-words font-medium text-ink">{cellView(h, r[i + 2])}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        />
        {report.sheets.length > 1 ? (
          <p className="border-t border-line px-4 py-3 text-xs text-ink-muted sm:px-5">
            The Excel file also includes: {report.sheets.slice(1).map((s) => s.name).join(", ")}.
          </p>
        ) : null}
      </section>
    </div>
  );
}
