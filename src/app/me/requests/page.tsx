import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, todayIst } from "@/lib/dates";
import { formatTimeIst } from "@/lib/attendance";
import { PageHeader } from "@/components/ui/page-header";
import { KpiCard } from "@/components/ui/kpi-card";
import { LinkTabs } from "@/components/ui/tabs";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { RequestBadge } from "@/components/ui/status-badge";
import { cardClass } from "@/components/ui/styles";
import { IconCalendar, IconClock, IconFile, IconLeave } from "@/components/icons";
import { cancelRequest, submitCorrection, submitLeave } from "./actions";
import { CancelButton, CorrectionForm, LeaveForm } from "./request-forms";

export const metadata: Metadata = { title: "Leave & corrections · MENTORLIVE Attendance" };

type Balance = {
  leave_type_id: string;
  leave_type: string;
  leave_type_name: string;
  entitled_days: number;
  carried_over_days: number;
  used_days: number;
  pending_days: number;
  remaining_days: number;
};

type LeaveRow = {
  id: string;
  start_date: string;
  end_date: string;
  is_half_day: boolean;
  half_day_session: string | null;
  days: number;
  reason: string;
  status: string;
  decision_note: string | null;
  created_at: string;
  document_path: string | null;
  leave_types: { name: string } | null;
};

type CorrRow = {
  id: string;
  work_date: string;
  requested_check_in_at: string | null;
  requested_check_out_at: string | null;
  reason: string;
  status: string;
  decision_note: string | null;
  created_at: string;
};

const num = (n: number) => String(Number(n));

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireUser();
  const { tab: rawTab } = await searchParams;
  const tab = rawTab === "correction" ? "correction" : "leave";
  const supabase = await createClient();
  const today = todayIst();
  const year = Number(today.slice(0, 4)); // leave year = calendar year

  const [{ data: balances }, { data: types }, { data: s }, { data: leaves }, { data: corrections }, { data: holidays }] = await Promise.all([
    supabase.from("leave_balance_summary").select("*").eq("user_id", me.id).eq("leave_year", year),
    supabase.from("leave_types").select("id, key, name, is_paid, annual_days").eq("is_active", true).order("sort_order"),
    supabase.from("settings").select("document_max_mb, correction_window_working_days, working_weekdays").single(),
    supabase
      .from("leave_requests")
      .select("id, start_date, end_date, is_half_day, half_day_session, days, reason, status, decision_note, created_at, document_path, leave_types(name)")
      .eq("user_id", me.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("correction_requests")
      .select("id, work_date, requested_check_in_at, requested_check_out_at, reason, status, decision_note, created_at")
      .eq("user_id", me.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("holidays").select("holiday_date").gte("holiday_date", today),
  ]);

  const bal = (balances ?? []) as Balance[];
  const remainingByType = new Map(bal.map((b) => [b.leave_type_id, Number(b.remaining_days) - Number(b.pending_days)]));
  const anyUsedUp = bal.some((b) => Number(b.remaining_days) - Number(b.pending_days) <= 0);
  const typeOptions = (types ?? [])
    .filter((t) => t.is_paid || anyUsedUp) // unpaid is offered once a type is used up
    .map((t) => ({
      id: t.id,
      label: t.is_paid ? `${t.name} (${remainingByType.get(t.id) ?? 0} left)` : `${t.name} (admin decides)`,
    }));

  const leaveRows = (leaves ?? []) as unknown as LeaveRow[];
  const corrRows = (corrections ?? []) as unknown as CorrRow[];

  // Documents: short-lived links, only for your own files (storage rules).
  const docLinks = new Map<string, string>();
  const withDocs = leaveRows.filter((l) => l.document_path);
  if (withDocs.length) {
    const { data: links } = await supabase.storage
      .from("leave-documents")
      .createSignedUrls(withDocs.map((l) => l.document_path as string), 300);
    withDocs.forEach((l, n) => {
      const url = links?.[n]?.signedUrl;
      if (url) docLinks.set(l.id, url);
    });
  }

  const minCorrection = new Date(Date.parse(`${today}T00:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
  const pendingLeave = leaveRows.filter((l) => l.status === "pending").length;
  const pendingCorr = corrRows.filter((c) => c.status === "pending").length;

  const when = (l: LeaveRow) =>
    l.is_half_day
      ? `${formatDate(l.start_date)} (${l.half_day_session} half)`
      : l.start_date === l.end_date
        ? formatDate(l.start_date)
        : `${formatDate(l.start_date)} – ${formatDate(l.end_date)}`;
  const corrTimes = (c: CorrRow) =>
    [c.requested_check_in_at ? `in ${formatTimeIst(c.requested_check_in_at)}` : null, c.requested_check_out_at ? `out ${formatTimeIst(c.requested_check_out_at)}` : null]
      .filter(Boolean)
      .join(", ");

  const leaveColumns: Column<LeaveRow>[] = [
    { key: "type", header: "Category", cell: (l) => <span className="font-medium text-ink">{l.leave_types?.name}</span> },
    { key: "dates", header: "Dates", cell: (l) => <span className="whitespace-nowrap">{when(l)}</span> },
    { key: "days", header: "Days", align: "right", cell: (l) => num(l.days) },
    { key: "status", header: "Status", cell: (l) => <RequestBadge status={l.status} /> },
    { key: "sent", header: "Submitted", cell: (l) => <span className="whitespace-nowrap text-ink-muted">{formatDateTime(l.created_at)}</span> },
    {
      key: "info",
      header: "Reason and note",
      cell: (l) => (
        <div className="max-w-xs text-xs">
          <p className="text-ink">{l.reason}</p>
          {l.decision_note ? <p className="mt-0.5 text-ink-muted">Reviewer: {l.decision_note}</p> : null}
          {docLinks.get(l.id) ? (
            <a href={docLinks.get(l.id)} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 font-semibold text-brand hover:underline">
              <IconFile className="h-3.5 w-3.5" /> Document
            </a>
          ) : null}
        </div>
      ),
    },
    { key: "actions", header: "Actions", align: "right", cell: (l) => (l.status === "pending" ? <CancelButton action={cancelRequest} kind="leave" id={l.id} /> : null) },
  ];

  const corrColumns: Column<CorrRow>[] = [
    { key: "date", header: "Date", cell: (c) => <span className="whitespace-nowrap font-medium text-ink">{formatDate(c.work_date)}</span> },
    { key: "times", header: "Requested times", cell: (c) => corrTimes(c) },
    { key: "status", header: "Status", cell: (c) => <RequestBadge status={c.status} /> },
    { key: "sent", header: "Submitted", cell: (c) => <span className="whitespace-nowrap text-ink-muted">{formatDateTime(c.created_at)}</span> },
    {
      key: "info",
      header: "Reason and note",
      cell: (c) => (
        <div className="max-w-xs text-xs">
          <p className="text-ink">{c.reason}</p>
          {c.decision_note ? <p className="mt-0.5 text-ink-muted">Reviewer: {c.decision_note}</p> : null}
        </div>
      ),
    },
    { key: "actions", header: "Actions", align: "right", cell: (c) => (c.status === "pending" ? <CancelButton action={cancelRequest} kind="correction" id={c.id} /> : null) },
  ];

  return (
    <div>
      <PageHeader title="Leave & corrections" description="Ask for time off, or fix a missed or wrong check-in or check-out." />

      <section aria-label={`Leave balance for ${year}`} className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {bal.map((b) => (
          <KpiCard
            key={b.leave_type_id}
            label={b.leave_type_name}
            value={num(b.remaining_days)}
            icon={<IconLeave />}
            tone={Number(b.remaining_days) <= 0 ? "danger" : "brand"}
            hint={`of ${num(Number(b.entitled_days) + Number(b.carried_over_days))} ${Number(b.entitled_days) + Number(b.carried_over_days) === 1 ? "day" : "days"}${Number(b.pending_days) ? ` · ${num(b.pending_days)} pending` : ""}`}
          />
        ))}
        {!bal.length ? <p className={`${cardClass} col-span-full p-4 text-sm text-ink-muted`}>No leave balance yet.</p> : null}
      </section>

      <LinkTabs
        label="Requests"
        active={tab}
        items={[
          { key: "leave", label: "Leave requests", href: "/me/requests", count: pendingLeave || undefined },
          { key: "correction", label: "Attendance corrections", href: "/me/requests?tab=correction", count: pendingCorr || undefined },
        ]}
      />

      {tab === "leave" ? (
        <div className="space-y-6">
          <section className={`${cardClass} p-4 sm:p-6`} aria-labelledby="leave-form-heading">
            <h2 id="leave-form-heading" className="text-base font-semibold text-ink">
              Request leave
            </h2>
            <p className="mb-5 mt-0.5 text-sm text-ink-muted">Leave must be approved by HR. Past dates cannot be requested.</p>
            <LeaveForm
              action={submitLeave}
              types={typeOptions}
              today={today}
              maxMb={s?.document_max_mb ?? null}
              weekdays={(s?.working_weekdays as number[] | undefined) ?? [1, 2, 3, 4, 5, 6]}
              holidays={(holidays ?? []).map((h) => h.holiday_date as string)}
            />
          </section>

          <section className={`${cardClass} overflow-hidden`} aria-labelledby="leave-history-heading">
            <div className="border-b border-line p-4 sm:p-5">
              <h2 id="leave-history-heading" className="text-base font-semibold text-ink">
                Leave history
              </h2>
            </div>
            <DataTable
              caption="Leave requests"
              columns={leaveColumns}
              rows={leaveRows}
              rowKey={(l) => l.id}
              empty={<EmptyState icon={<IconCalendar />} title="No leave requests yet" description="Requests you send appear here with their status." />}
              renderMobile={(l) => (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{l.leave_types?.name}</p>
                      <p className="text-xs text-ink-muted">
                        {when(l)} · {num(l.days)} day{Number(l.days) === 1 ? "" : "s"}
                      </p>
                    </div>
                    <RequestBadge status={l.status} />
                  </div>
                  <p className="text-xs text-ink">{l.reason}</p>
                  {l.decision_note ? <p className="text-xs text-ink-muted">Reviewer: {l.decision_note}</p> : null}
                  {docLinks.get(l.id) ? (
                    <a href={docLinks.get(l.id)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-brand">
                      <IconFile className="h-3.5 w-3.5" /> View document
                    </a>
                  ) : null}
                  {l.status === "pending" ? <CancelButton action={cancelRequest} kind="leave" id={l.id} /> : null}
                </div>
              )}
            />
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <section className={`${cardClass} p-4 sm:p-6`} aria-labelledby="corr-form-heading">
            <h2 id="corr-form-heading" className="text-base font-semibold text-ink">
              Request an attendance correction
            </h2>
            <p className="mb-5 mt-0.5 text-sm text-ink-muted">
              For a missed check-out or a wrong time, within {s?.correction_window_working_days ?? 2} working days of the date. The original record is kept.
            </p>
            <CorrectionForm action={submitCorrection} today={today} minDate={minCorrection} />
          </section>

          <section className={`${cardClass} overflow-hidden`} aria-labelledby="corr-history-heading">
            <div className="border-b border-line p-4 sm:p-5">
              <h2 id="corr-history-heading" className="text-base font-semibold text-ink">
                Correction history
              </h2>
            </div>
            <DataTable
              caption="Attendance corrections"
              columns={corrColumns}
              rows={corrRows}
              rowKey={(c) => c.id}
              empty={<EmptyState icon={<IconClock />} title="No corrections yet" description="Corrections you send appear here with their status." />}
              renderMobile={(c) => (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">{formatDate(c.work_date)}</p>
                      <p className="text-xs text-ink-muted">{corrTimes(c)}</p>
                    </div>
                    <RequestBadge status={c.status} />
                  </div>
                  <p className="text-xs text-ink">{c.reason}</p>
                  {c.decision_note ? <p className="text-xs text-ink-muted">Reviewer: {c.decision_note}</p> : null}
                  {c.status === "pending" ? <CancelButton action={cancelRequest} kind="correction" id={c.id} /> : null}
                </div>
              )}
            />
          </section>
        </div>
      )}
    </div>
  );
}
