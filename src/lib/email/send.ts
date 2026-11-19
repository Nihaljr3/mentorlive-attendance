import "server-only";
import { Resend } from "resend";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

export type EmailMessage = {
  kind: string; // e.g. "setup_link" (stored in email_log)
  userId: string | null; // main recipient's profile id (for the log)
  to: string[];
  cc?: string[];
  subject: string;
  html: string;
  text: string;
};

let client: Resend | null = null;

/**
 * Send an email. Never throws: if email is not configured or Resend fails,
 * the attempt is logged (status skipped/failed) and false is returned.
 * Email addresses and message bodies are not logged.
 */
export async function sendEmail(msg: EmailMessage): Promise<boolean> {
  const env = serverEnv();
  const to = msg.to.filter(Boolean);
  let status: "sent" | "skipped" | "failed" = "sent";
  let error: string | null = null;

  if (!to.length) {
    status = "skipped";
    error = "no recipient email";
  } else if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    status = "skipped";
    error = "email not configured (RESEND_API_KEY / EMAIL_FROM)";
  } else {
    try {
      client ??= new Resend(env.RESEND_API_KEY);
      const { error: sendErr } = await client.emails.send({
        from: `MENTORLIVE Attendance <${env.EMAIL_FROM}>`,
        to,
        cc: msg.cc?.filter((c) => c && !to.includes(c)),
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      });
      if (sendErr) {
        status = "failed";
        error = sendErr.message.slice(0, 300);
      }
    } catch (e) {
      status = "failed";
      error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    }
  }

  if (status !== "sent") console.warn(`[email] ${msg.kind} ${status}: ${error}`);

  try {
    await createAdminClient().from("email_log").insert({
      kind: msg.kind,
      user_id: msg.userId,
      subject: msg.subject.slice(0, 200),
      status,
      error,
    });
  } catch {
    // logging must never break the action
  }
  return status === "sent";
}
