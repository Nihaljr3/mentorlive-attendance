import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { sendEmail } from "./send";
import { renderEmail } from "./templates";

const appUrl = () => publicEnv().NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

type Person = { id: string; full_name: string; contact_email: string | null; role: string };

/** Active admins with their role key (admin = HR, backup_admin = founder). */
async function admins(): Promise<Person[]> {
  const { data } = await createAdminClient()
    .from("profiles")
    .select("id, full_name, contact_email, is_active, exit_date, user_roles(roles(key, is_admin))")
    .eq("account_type", "admin")
    .eq("is_active", true);
  return (data ?? []).map((p) => ({
    id: p.id,
    full_name: p.full_name,
    contact_email: p.contact_email,
    role: (p.user_roles as unknown as { roles: { key: string } | null } | null)?.roles?.key ?? "admin",
  }));
}

async function person(id: string) {
  const { data } = await createAdminClient().from("profiles").select("id, full_name, contact_email").eq("id", id).maybeSingle();
  return data;
}

const emails = (ps: Person[]) => ps.map((p) => p.contact_email).filter((e): e is string => Boolean(e));

/** Setup link (new employee or password reset). Returns true if sent. */
export async function notifySetupLink(userId: string, code: string, url: string, expires: string, isReset: boolean) {
  const p = await person(userId);
  const { html, text } = renderEmail({
    heading: isReset ? "Set a new password" : "Welcome to MENTORLIVE Attendance",
    lines: [
      `Hello ${p?.full_name ?? ""},`,
      `Your employee code is ${code}. You will log in with this code.`,
      `Use the button below to ${isReset ? "set a new" : "choose your"} password. The link works once and expires on ${expires} IST.`,
      "If you did not expect this email, please tell HR.",
    ],
    button: { label: isReset ? "Set new password" : "Set my password", url },
  });
  return sendEmail({
    kind: isReset ? "password_reset" : "setup_link",
    userId,
    to: p?.contact_email ? [p.contact_email] : [],
    subject: isReset ? "Set a new password for MENTORLIVE Attendance" : "Your MENTORLIVE Attendance account",
    html,
    text,
  });
}

/** A new leave/correction request: to HR admin; to backup admin if HR is the requester. */
export async function notifyRequestSubmitted(kind: "leave" | "correction", requesterId: string, summary: string) {
  const [requester, all] = await Promise.all([person(requesterId), admins()]);
  const others = all.filter((a) => a.id !== requesterId);
  const hr = others.filter((a) => a.role === "admin");
  const to = hr.length ? hr : others.filter((a) => a.role === "backup_admin");
  const { html, text } = renderEmail({
    heading: kind === "leave" ? "New leave request" : "New correction request",
    lines: [`${requester?.full_name ?? "An employee"} sent a ${kind} request: ${summary}.`, "Please approve or reject it."],
    button: { label: "Open approvals", url: `${appUrl()}/admin/approvals` },
  });
  return sendEmail({
    kind: `${kind}_submitted`,
    userId: to[0]?.id ?? null,
    to: emails(to),
    subject: `${kind === "leave" ? "Leave" : "Correction"} request from ${requester?.full_name ?? "an employee"}`,
    html,
    text,
  });
}

/** Decision on a request: to the employee. */
export async function notifyDecision(
  kind: "leave" | "correction",
  userId: string,
  decision: "approved" | "rejected",
  summary: string,
  note: string | null,
) {
  const p = await person(userId);
  const word = decision === "approved" ? "approved" : "rejected";
  const { html, text } = renderEmail({
    heading: `Your ${kind} request was ${word}`,
    lines: [`Hello ${p?.full_name ?? ""},`, `Your ${kind} request (${summary}) was ${word}.`, ...(note ? [`Note: ${note}`] : [])],
    button: { label: "View my requests", url: `${appUrl()}/me/requests` },
  });
  return sendEmail({
    kind: `${kind}_${decision}`,
    userId,
    to: p?.contact_email ? [p.contact_email] : [],
    subject: `${kind === "leave" ? "Leave" : "Correction"} request ${word}`,
    html,
    text,
  });
}

/** Escalation: to backup admin, HR copied. */
export async function notifyEscalations(items: { full_name: string; employee_code: string; detail: string }[]) {
  if (!items.length) return true;
  const all = await admins();
  const backup = all.filter((a) => a.role === "backup_admin");
  const hr = all.filter((a) => a.role === "admin");
  const { html, text } = renderEmail({
    heading: "Requests waiting too long",
    lines: [
      `${items.length} request${items.length === 1 ? " has" : "s have"} not been decided within the time limit:`,
      ...items.map((i) => `• ${i.full_name} (${i.employee_code}): ${i.detail}`),
      "As backup admin, please approve or reject them.",
    ],
    button: { label: "Open approvals", url: `${appUrl()}/admin/approvals` },
  });
  return sendEmail({
    kind: "escalation",
    userId: backup[0]?.id ?? null,
    to: emails(backup.length ? backup : hr),
    cc: backup.length ? emails(hr) : [],
    subject: `${items.length} request${items.length === 1 ? "" : "s"} escalated to you`,
    html,
    text,
  });
}

/** Evening reminder for a missed check-out. */
export async function notifyMissingCheckout(p: { user_id: string; full_name: string; contact_email: string | null }) {
  const { html, text } = renderEmail({
    heading: "You did not check out today",
    lines: [
      `Hello ${p.full_name},`,
      "You checked in today but did not check out, so today shows as Incomplete.",
      "Please send a correction with the time you left, within 2 working days.",
    ],
    button: { label: "Request a correction", url: `${appUrl()}/me/requests#correction` },
  });
  return sendEmail({
    kind: "missing_checkout",
    userId: p.user_id,
    to: p.contact_email ? [p.contact_email] : [],
    subject: "Reminder: you did not check out today",
    html,
    text,
  });
}
