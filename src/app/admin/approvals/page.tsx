import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatTimeIst } from "@/lib/attendance";
import { badgeCoral, badgeMuted, badgeSoft, cardClass } from "@/components/ui/styles";
import { decideRequest } from "./actions";
import { DecideForm } from "./decide-form";

export const metadata: Metadata = { title: "Approvals · MENTORLIVE Attendance" };

type Pending = {
  kind: "leave" | "correction";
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
};

export default async function ApprovalsPage() {
  const me = await requireAdmin();
  const supabase = await createClient();
  const [{ data, error }, { data: s }, { data: recentLeave }, { data: recentCorr }] = await Promise.all([
    supabase.rpc("admin_pending_requests"),
    supabase.from("settings").select("escalation_after_working_days").single(),
    supabase
      .from("leave_requests")
      .select("id, status, start_date, end_date, days, decided_at, decision_note, profiles!leave_requests_user_id_fkey(full_name, employee_code), leave_types(name)")
      .in("status", ["approved", "rejected"])
      .order("decided_at", { ascending: false })
      .limit(10),
    supabase
      .from("correction_requests")
      .select("id, status, work_date, decided_at, decision_note, profiles!correction_requests_user_id_fkey(full_name, employee_code)")
      .in("status", ["approved", "rejected"])
      .order("decided_at", { ascending: false })
      .limit(10),
  ]);
  if (error) throw new Error(error.message);
  const items = (data ?? []) as Pending[];
  const limit = s?.escalation_after_working_days ?? 2;

  const docLinks = new Map<string, string>();
  for (const i of items) {
    if (i.document_path) {
      const { data: link } = await supabase.storage.from("leave-documents").createSignedUrl(i.document_path, 600);
      if (link?.signedUrl) docLinks.set(i.id, link.signedUrl);
    }
  }

  const recent = [
    ...(recentLeave ?? []).map((r) => ({
      id: r.id,
      when: r.decided_at as string,
      status: r.status as string,
      who: r.profiles as unknown as { full_name: string; employee_code: string },
      what: `${(r.leave_types as unknown as { name: string })?.name}, ${formatDate(r.start_date)}${r.end_date !== r.start_date ? ` – ${formatDate(r.end_date)}` : ""}`,
      note: r.decision_note as string | null,
    })),
    ...(recentCorr ?? []).map((r) => ({
      id: r.id,
      when: r.decided_at as string,
      status: r.status as string,
      who: r.profiles as unknown as { full_name: string; employee_code: string },
      what: `Correction, ${formatDate(r.work_date)}`,
      note: r.decision_note as string | null,
    })),
  ]
    .sort((a, b) => (a.when < b.when ? 1 : -1))
    .slice(0, 10);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-brand">Approvals</h1>
        <p className="text-sm text-ink-muted">
          Requests waiting more than {limit} working days are marked for the backup admin. You cannot decide your own requests.
        </p>
      </div>

      {items.length ? (
        <ul className="space-y-4">
          {items.map((i) => (
            <li key={i.id} className={`${cardClass} ${i.overdue ? "border-coral" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink">
                    <Link href={`/admin/employees/${i.user_id}`} className="hover:text-brand">
                      {i.full_name}
                    </Link>{" "}
                    <span className="text-sm font-medium text-brand">{i.employee_code}</span>
                    {i.account_type === "admin" ? <span className="text-sm text-ink-muted"> · Admin</span> : null}
                  </p>
                  <p className="text-xs text-ink-muted">Sent {formatDateTime(i.created_at)}</p>
                </div>
                <span className="flex gap-1">
                  <span className={badgeSoft}>{i.kind === "leave" ? "Leave" : "Correction"}</span>
                  {i.overdue ? <span className={badgeCoral}>Escalated</span> : null}
                </span>
              </div>

              {i.kind === "leave" ? (
                <div className="mt-3 text-sm text-ink">
                  <p className="font-medium">
                    {i.leave_type}:{" "}
                    {i.is_half_day
                      ? `${formatDate(i.start_date)} (${i.half_day_session} half)`
                      : i.start_date === i.end_date
                        ? formatDate(i.start_date)
                        : `${formatDate(i.start_date)} – ${formatDate(i.end_date)}`}{" "}
                    · {Number(i.days)} day{Number(i.days) === 1 ? "" : "s"}
                  </p>
                  {i.remaining !== null ? (
                    <p className="text-ink-muted">
                      {Number(i.remaining)} days left of this type before this request
                    </p>
                  ) : (
                    <p className="text-ink-muted">Unpaid leave: does not use the balance.</p>
                  )}
                </div>
              ) : (
                <div className="mt-3 text-sm text-ink">
                  <p className="font-medium">
                    {formatDate(i.work_date)}:{" "}
                    {i.requested_check_in_at ? `check-in ${formatTimeIst(i.requested_check_in_at)}` : ""}
                    {i.requested_check_in_at && i.requested_check_out_at ? ", " : ""}
                    {i.requested_check_out_at ? `check-out ${formatTimeIst(i.requested_check_out_at)}` : ""}
                  </p>
                  <Link href={`/admin?date=${i.work_date}`} className="text-brand underline">
                    See that day
                  </Link>
                </div>
              )}

              <p className="mt-2 rounded-lg bg-brand-soft/60 px-3 py-2 text-sm text-ink">{i.reason}</p>
              {docLinks.get(i.id) ? (
                <a href={docLinks.get(i.id)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-brand underline">
                  View document
                </a>
              ) : null}

              {i.user_id === me.id ? (
                <p className="mt-3 text-sm text-ink-muted">This is your own request. The other admin decides it.</p>
              ) : (
                <DecideForm action={decideRequest} kind={i.kind} id={i.id} />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className={`${cardClass} text-sm text-ink-muted`}>Nothing waiting for approval.</p>
      )}

      <section className={cardClass}>
        <h2 className="mb-3 text-lg font-semibold text-brand">Recently decided</h2>
        {recent.length ? (
          <ul className="divide-y divide-line">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <span className="min-w-0 flex-1 text-ink">
                  {r.who?.full_name} <span className="text-ink-muted">{r.who?.employee_code}</span> · {r.what}
                  {r.note ? <span className="text-ink-muted"> — {r.note}</span> : null}
                </span>
                <span className={r.status === "approved" ? badgeSoft : badgeMuted}>
                  {r.status === "approved" ? "Approved" : "Rejected"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">None yet.</p>
        )}
      </section>
    </div>
  );
}
