import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatTimeIst } from "@/lib/attendance";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/states";
import { RequestBadge, StatusBadge } from "@/components/ui/status-badge";
import { cardClass } from "@/components/ui/styles";
import { IconApprovals, IconCheck, IconFile } from "@/components/icons";
import { onDutyAmount, onDutyWhen } from "@/lib/on-duty";
import { decideRequest } from "./actions";
import { DecisionActions } from "./decision-actions";

export const metadata: Metadata = { title: "Approvals · MENTORLIVE Attendance" };

type Pending = {
  kind: "leave" | "correction" | "on_duty";
  id: string;
  user_id: string;
  employee_code: string;
  full_name: string;
  account_type: string;
  created_at: string;
  overdue: boolean;
  leave_type: string | null;
  start_date: string | null;
  end_date: string | null;
  is_half_day: boolean | null;
  half_day_session: string | null;
  days: number | null;
  remaining: number | null;
  work_date: string | null;
  requested_check_in_at: string | null;
  requested_check_out_at: string | null;
  reason: string;
  document_path: string | null;
  duty_type: string | null;
  duty_unit: "days" | "hours" | null;
  duty_start_time: string | null;
  duty_end_time: string | null;
  duty_minutes: number | null;
};

const KIND_LABEL = { leave: "Leave request", correction: "Attendance correction", on_duty: "On duty" } as const;

function dutyOf(i: Pending) {
  return { unit: i.duty_unit ?? "days", start_date: i.start_date, end_date: i.end_date, start_time: i.duty_start_time, end_time: i.duty_end_time, days: i.days, minutes: i.duty_minutes };
}

type Decided = {
  id: string;
  kind: "Leave" | "Correction" | "On duty";
  person: { full_name: string; employee_code: string };
  detail: string;
  status: string;
  decidedAt: string;
  reviewer: string;
  note: string | null;
};

function leaveWhen(i: { is_half_day: boolean | null; half_day_session: string | null; start_date: string | null; end_date: string | null }) {
  return i.is_half_day
    ? `${formatDate(i.start_date)} (${i.half_day_session} half)`
    : i.start_date === i.end_date
      ? formatDate(i.start_date)
      : `${formatDate(i.start_date)} – ${formatDate(i.end_date)}`;
}

export default async function ApprovalsPage() {
  const me = await requireAdmin();
  const supabase = await createClient();
  const [{ data, error }, { data: s }, { data: recentLeave }, { data: recentCorr }, { data: recentDuty }] = await Promise.all([
    supabase.rpc("admin_pending_requests"),
    supabase.from("settings").select("escalation_after_working_days").single(),
    supabase
      .from("leave_requests")
      .select(
        "id, status, start_date, end_date, is_half_day, half_day_session, days, decided_at, decision_note, person:profiles!leave_requests_user_id_fkey(full_name, employee_code), decider:profiles!leave_requests_decided_by_fkey(full_name), leave_types(name)",
      )
      .in("status", ["approved", "rejected"])
      .order("decided_at", { ascending: false })
      .limit(15),
    supabase
      .from("correction_requests")
      .select(
        "id, status, work_date, requested_check_in_at, requested_check_out_at, decided_at, decision_note, person:profiles!correction_requests_user_id_fkey(full_name, employee_code), decider:profiles!correction_requests_decided_by_fkey(full_name)",
      )
      .in("status", ["approved", "rejected"])
      .order("decided_at", { ascending: false })
      .limit(15),
    supabase
      .from("on_duty_requests")
      .select(
        "id, status, unit, start_date, end_date, start_time, end_time, days, minutes, decided_at, decision_note, person:profiles!on_duty_requests_user_id_fkey(full_name, employee_code), decider:profiles!on_duty_requests_decided_by_fkey(full_name), on_duty_types(name)",
      )
      .in("status", ["approved", "rejected"])
      .order("decided_at", { ascending: false })
      .limit(15),
  ]);
  if (error) throw new Error(error.message);
  const items = (data ?? []) as Pending[];
  const limit = s?.escalation_after_working_days ?? 2;

  const docLinks = new Map<string, string>();
  // One storage request for all documents (was one request per document).
  const withDocs = items.filter((i) => i.document_path);
  if (withDocs.length) {
    const { data: links } = await supabase.storage
      .from("leave-documents")
      .createSignedUrls(withDocs.map((i) => i.document_path as string), 600);
    withDocs.forEach((i, n) => {
      const url = links?.[n]?.signedUrl;
      if (url) docLinks.set(i.id, url);
    });
  }

  type LeaveRow = {
    id: string; status: string; start_date: string; end_date: string; is_half_day: boolean; half_day_session: string | null;
    decided_at: string; decision_note: string | null;
    person: { full_name: string; employee_code: string }; decider: { full_name: string } | null; leave_types: { name: string };
  };
  type CorrRow = {
    id: string; status: string; work_date: string; requested_check_in_at: string | null; requested_check_out_at: string | null;
    decided_at: string; decision_note: string | null;
    person: { full_name: string; employee_code: string }; decider: { full_name: string } | null;
  };
  type DutyRow = {
    id: string; status: string; unit: "days" | "hours"; start_date: string; end_date: string; start_time: string | null; end_time: string | null;
    days: number | null; minutes: number | null; decided_at: string; decision_note: string | null;
    person: { full_name: string; employee_code: string }; decider: { full_name: string } | null; on_duty_types: { name: string };
  };

  const decided: Decided[] = [
    ...((recentLeave ?? []) as unknown as LeaveRow[]).map((r): Decided => ({
      id: r.id,
      kind: "Leave",
      person: r.person,
      detail: `${r.leave_types.name} · ${leaveWhen(r)}`,
      status: r.status,
      decidedAt: r.decided_at,
      reviewer: r.decider?.full_name ?? "—",
      note: r.decision_note,
    })),
    ...((recentCorr ?? []) as unknown as CorrRow[]).map((r): Decided => ({
      id: r.id,
      kind: "Correction",
      person: r.person,
      detail: `${formatDate(r.work_date)}${r.requested_check_in_at ? ` · in ${formatTimeIst(r.requested_check_in_at)}` : ""}${r.requested_check_out_at ? ` · out ${formatTimeIst(r.requested_check_out_at)}` : ""}`,
      status: r.status,
      decidedAt: r.decided_at,
      reviewer: r.decider?.full_name ?? "—",
      note: r.decision_note,
    })),
    ...((recentDuty ?? []) as unknown as DutyRow[]).map((r): Decided => ({
      id: r.id,
      kind: "On duty",
      person: r.person,
      detail: `${r.on_duty_types.name} · ${onDutyWhen(r)}`,
      status: r.status,
      decidedAt: r.decided_at,
      reviewer: r.decider?.full_name ?? "—",
      note: r.decision_note,
    })),
  ]
    .sort((a, b) => (a.decidedAt < b.decidedAt ? 1 : -1))
    .slice(0, 15);

  const columns: Column<Decided>[] = [
    {
      key: "who",
      header: "Employee",
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar name={r.person.full_name} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{r.person.full_name}</p>
            <p className="font-mono text-xs text-ink-muted">{r.person.employee_code}</p>
          </div>
        </div>
      ),
    },
    { key: "type", header: "Request", cell: (r) => <StatusBadge tone="info">{r.kind}</StatusBadge> },
    { key: "detail", header: "Details", cell: (r) => <span className="text-ink-muted">{r.detail}</span> },
    { key: "decision", header: "Decision", cell: (r) => <RequestBadge status={r.status} /> },
    { key: "when", header: "Decided", cell: (r) => <span className="whitespace-nowrap text-ink-muted">{formatDateTime(r.decidedAt)}</span> },
    { key: "by", header: "Reviewer", cell: (r) => r.reviewer },
    { key: "note", header: "Note", cell: (r) => <span className="text-ink-muted">{r.note ?? "—"}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Approvals"
        description={`Leave, on duty and attendance corrections. Requests waiting more than ${limit} working days are flagged for the backup admin. You cannot decide your own requests.`}
      />

      <section aria-labelledby="pending-heading" className="mb-8">
        <div className="mb-3 flex items-center gap-2">
          <h2 id="pending-heading" className="text-base font-semibold text-ink">
            Pending requests
          </h2>
          <StatusBadge tone={items.length ? "warning" : "neutral"}>{items.length}</StatusBadge>
        </div>

        {items.length ? (
          <ul className="space-y-4">
            {items.map((i) => {
              const summary =
                i.kind === "leave"
                  ? `${i.leave_type}: ${leaveWhen(i)} (${Number(i.days)} day${Number(i.days) === 1 ? "" : "s"})`
                  : i.kind === "on_duty"
                    ? `On duty (${i.duty_type}): ${onDutyWhen(dutyOf(i))} (${onDutyAmount(dutyOf(i))})`
                    : `Correction for ${formatDate(i.work_date)}${i.requested_check_in_at ? `, check-in ${formatTimeIst(i.requested_check_in_at)}` : ""}${i.requested_check_out_at ? `, check-out ${formatTimeIst(i.requested_check_out_at)}` : ""}`;
              return (
                <li key={i.id} className={`${cardClass} overflow-hidden border-l-4 ${i.overdue ? "border-l-coral" : "border-l-warning"}`}>
                  <div className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={i.full_name} />
                        <div className="min-w-0">
                          <Link href={`/admin/employees/${i.user_id}`} className="block truncate font-semibold text-ink hover:text-brand">
                            {i.full_name}
                          </Link>
                          <p className="text-xs text-ink-muted">
                            {i.employee_code}
                            {i.account_type === "admin" ? " · Administrator" : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone="info">{KIND_LABEL[i.kind]}</StatusBadge>
                        <StatusBadge tone="warning">Pending</StatusBadge>
                        {i.overdue ? <StatusBadge tone="danger">Escalated</StatusBadge> : null}
                      </div>
                    </div>

                    <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                      <div>
                        <dt className="text-xs text-ink-muted">{i.kind === "leave" ? "Leave" : i.kind === "on_duty" ? "On duty" : "Date and times"}</dt>
                        <dd className="mt-0.5 font-medium text-ink">
                          {i.kind === "leave"
                            ? `${i.leave_type}: ${leaveWhen(i)}`
                            : i.kind === "on_duty"
                              ? `${i.duty_type}: ${onDutyWhen(dutyOf(i))}`
                              : `${formatDate(i.work_date)}${i.requested_check_in_at ? ` · in ${formatTimeIst(i.requested_check_in_at)}` : ""}${i.requested_check_out_at ? ` · out ${formatTimeIst(i.requested_check_out_at)}` : ""}`}
                        </dd>
                        {i.kind === "leave" ? (
                          <dd className="text-xs text-ink-muted">
                            {Number(i.days)} day{Number(i.days) === 1 ? "" : "s"} ·{" "}
                            {i.remaining !== null ? `${Number(i.remaining)} left of this type before this request` : "Unpaid: does not use the balance"}
                          </dd>
                        ) : i.kind === "on_duty" ? (
                          <dd className="text-xs text-ink-muted">{onDutyAmount(dutyOf(i))} · Counts as working time, not leave</dd>
                        ) : null}
                      </div>
                      <div>
                        <dt className="text-xs text-ink-muted">Submitted</dt>
                        <dd className="mt-0.5 font-medium text-ink">{formatDateTime(i.created_at)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-ink-muted">Supporting document</dt>
                        <dd className="mt-0.5">
                          {docLinks.get(i.id) ? (
                            <a href={docLinks.get(i.id)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                              <IconFile className="h-4 w-4" /> View document
                            </a>
                          ) : (
                            <span className="text-ink-muted">None attached</span>
                          )}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-4 rounded-lg bg-canvas px-3 py-2.5 text-sm text-ink">
                      <span className="text-xs font-medium text-ink-muted">Reason</span>
                      <p className="mt-0.5">{i.reason}</p>
                    </div>

                    <div className="mt-4 border-t border-line pt-4">
                      {i.user_id === me.id ? (
                        <p className="text-sm text-ink-muted">This is your own request. The other admin decides it.</p>
                      ) : (
                        <DecisionActions action={decideRequest} kind={i.kind} id={i.id} person={i.full_name} summary={summary} />
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className={cardClass}>
            <EmptyState icon={<IconApprovals />} title="All caught up" description="No leave, on duty or correction requests are waiting for a decision." />
          </div>
        )}
      </section>

      <section aria-labelledby="decided-heading">
        <h2 id="decided-heading" className="mb-3 text-base font-semibold text-ink">
          Recently decided
        </h2>
        <div className={`${cardClass} overflow-hidden`}>
          <DataTable
            caption="Recently decided requests"
            columns={columns}
            rows={decided}
            rowKey={(r) => `${r.kind}-${r.id}`}
            empty={<EmptyState icon={<IconCheck />} title="No decisions yet" description="Approved and rejected requests appear here." />}
            renderMobile={(r) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{r.person.full_name}</p>
                    <p className="text-xs text-ink-muted">
                      {r.kind} · {r.detail}
                    </p>
                  </div>
                  <RequestBadge status={r.status} />
                </div>
                <p className="text-xs text-ink-muted">
                  {formatDateTime(r.decidedAt)} by {r.reviewer}
                </p>
                {r.note ? <p className="text-xs text-ink">Note: {r.note}</p> : null}
              </div>
            )}
          />
        </div>
      </section>
    </div>
  );
}
