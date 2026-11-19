import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime, todayIst } from "@/lib/dates";
import { formatTimeIst } from "@/lib/attendance";
import { badgeCoral, badgeMuted, badgeSoft, cardClass } from "@/components/ui/styles";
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

const STATUS_BADGE: Record<string, string> = {
  pending: badgeMuted,
  approved: badgeSoft,
  rejected: badgeCoral,
  cancelled: badgeMuted,
};

export default async function RequestsPage() {
  const me = await requireUser();
  const supabase = await createClient();
  const today = todayIst();
  const year = Number(today.slice(0, 4)); // leave year = calendar year

  const [{ data: balances }, { data: types }, { data: s }, { data: leaves }, { data: corrections }] = await Promise.all([
    supabase.from("leave_balance_summary").select("*").eq("user_id", me.id).eq("leave_year", year),
    supabase.from("leave_types").select("id, key, name, is_paid, annual_days").eq("is_active", true).order("sort_order"),
    supabase.from("settings").select("document_max_mb, correction_window_working_days").single(),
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

  // Documents: short-lived links, only for your own files (storage rules).
  const docLinks = new Map<string, string>();
  for (const l of leaves ?? []) {
    if (l.document_path) {
      const { data } = await supabase.storage.from("leave-documents").createSignedUrl(l.document_path, 300);
      if (data?.signedUrl) docLinks.set(l.id, data.signedUrl);
    }
  }

  const minCorrection = new Date(Date.parse(`${today}T00:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);

  return (
    <>
      <h1 className="text-2xl font-bold text-brand">Leave &amp; corrections</h1>

      <section className={cardClass} aria-labelledby="bal-heading">
        <h2 id="bal-heading" className="mb-3 text-lg font-semibold text-brand">
          Leave left in {year}
        </h2>
        <div className="grid grid-cols-3 gap-3 text-center">
          {bal.map((b) => (
            <div key={b.leave_type_id} className="rounded-xl bg-brand-soft/60 px-2 py-3">
              <p className="text-xs text-ink-muted">{b.leave_type_name}</p>
              <p className="text-2xl font-bold text-brand">{Number(b.remaining_days)}</p>
              <p className="text-xs text-ink-muted">
                of {Number(b.entitled_days) + Number(b.carried_over_days)}
                {Number(b.pending_days) ? ` · ${Number(b.pending_days)} pending` : ""}
              </p>
            </div>
          ))}
        </div>
        {!bal.length ? <p className="text-sm text-ink-muted">No balance yet.</p> : null}
      </section>

      <section className={cardClass} aria-labelledby="leave-heading">
        <h2 id="leave-heading" className="mb-4 text-lg font-semibold text-brand">
          Request leave
        </h2>
        <LeaveForm action={submitLeave} types={typeOptions} today={today} maxMb={s?.document_max_mb ?? null} />
      </section>

      <section id="correction" className={`${cardClass} scroll-mt-4`} aria-labelledby="corr-heading">
        <h2 id="corr-heading" className="mb-1 text-lg font-semibold text-brand">
          Request a correction
        </h2>
        <p className="mb-4 text-sm text-ink-muted">
          For a missed check-out or a wrong time, within {s?.correction_window_working_days ?? 2} working days of the date.
        </p>
        <CorrectionForm action={submitCorrection} today={today} minDate={minCorrection} />
      </section>

      <section className={cardClass} aria-labelledby="mine-heading">
        <h2 id="mine-heading" className="mb-3 text-lg font-semibold text-brand">
          My requests
        </h2>
        <ul className="divide-y divide-line">
          {(leaves ?? []).map((l) => (
            <li key={l.id} className="flex flex-wrap items-start gap-3 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">
                  {(l.leave_types as unknown as { name: string } | null)?.name} ·{" "}
                  {l.is_half_day
                    ? `${formatDate(l.start_date)} (${l.half_day_session} half)`
                    : l.start_date === l.end_date
                      ? formatDate(l.start_date)
                      : `${formatDate(l.start_date)} – ${formatDate(l.end_date)}`}{" "}
                  <span className="font-normal text-ink-muted">({Number(l.days)} day{Number(l.days) === 1 ? "" : "s"})</span>
                </p>
                <p className="text-ink-muted">{l.reason}</p>
                {l.decision_note ? <p className="text-ink">Note: {l.decision_note}</p> : null}
                {docLinks.get(l.id) ? (
                  <a href={docLinks.get(l.id)} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
                    View document
                  </a>
                ) : null}
                <p className="text-xs text-ink-muted">Sent {formatDateTime(l.created_at)}</p>
              </div>
              <span className={STATUS_BADGE[l.status]}>{l.status[0].toUpperCase() + l.status.slice(1)}</span>
              {l.status === "pending" ? <CancelButton action={cancelRequest} kind="leave" id={l.id} /> : null}
            </li>
          ))}
          {(corrections ?? []).map((c) => (
            <li key={c.id} className="flex flex-wrap items-start gap-3 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">
                  Correction · {formatDate(c.work_date)}{" "}
                  <span className="font-normal text-ink-muted">
                    {c.requested_check_in_at ? `in ${formatTimeIst(c.requested_check_in_at)}` : ""}
                    {c.requested_check_in_at && c.requested_check_out_at ? ", " : ""}
                    {c.requested_check_out_at ? `out ${formatTimeIst(c.requested_check_out_at)}` : ""}
                  </span>
                </p>
                <p className="text-ink-muted">{c.reason}</p>
                {c.decision_note ? <p className="text-ink">Note: {c.decision_note}</p> : null}
                <p className="text-xs text-ink-muted">Sent {formatDateTime(c.created_at)}</p>
              </div>
              <span className={STATUS_BADGE[c.status]}>{c.status[0].toUpperCase() + c.status.slice(1)}</span>
              {c.status === "pending" ? <CancelButton action={cancelRequest} kind="correction" id={c.id} /> : null}
            </li>
          ))}
          {!leaves?.length && !corrections?.length ? <li className="py-2 text-sm text-ink-muted">No requests yet.</li> : null}
        </ul>
      </section>
    </>
  );
}
