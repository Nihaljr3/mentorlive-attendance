import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyEscalations, notifyMissingCheckout } from "@/lib/email/notify";

// Daily job, ~7:00 PM IST (Vercel cron "30 13 * * *" UTC). Vercel sends
// "Authorization: Bearer <CRON_SECRET>". Anyone else gets 401.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: NextRequest): boolean {
  const secret = serverEnv().CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

type StepResult = { ok: boolean; count?: number; detail?: string };

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const result: Record<string, StepResult> = {};

  async function step(name: string, fn: () => Promise<StepResult>) {
    try {
      result[name] = await fn();
    } catch (e) {
      result[name] = { ok: false, detail: e instanceof Error ? e.message.slice(0, 200) : "error" };
      console.error(`[cron] ${name} failed`, e);
    }
  }

  // 1. Escalations -> backup admin (HR copied)
  await step("escalations", async () => {
    const { data, error } = await admin.rpc("job_escalations");
    if (error) throw new Error(error.message);
    const items = (data ?? []) as { full_name: string; employee_code: string; detail: string }[];
    await notifyEscalations(items);
    return { ok: true, count: items.length };
  });

  // 2. Missed check-out reminders
  await step("missing_checkouts", async () => {
    const { data, error } = await admin.rpc("job_missing_checkouts");
    if (error) throw new Error(error.message);
    const people = (data ?? []) as { user_id: string; full_name: string; contact_email: string | null }[];
    for (const p of people) await notifyMissingCheckout(p);
    return { ok: true, count: people.length };
  });

  // 3. Leavers: deactivate and block login
  await step("deactivate_leavers", async () => {
    const { data, error } = await admin.rpc("job_deactivate_leavers");
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { user_id: string }[];
    for (const r of rows) {
      const { error: banErr } = await admin.auth.admin.updateUserById(r.user_id, { ban_duration: "876000h" });
      if (banErr) throw new Error(`block login failed: ${banErr.message}`);
    }
    return { ok: true, count: rows.length };
  });

  // 4. 1-year purge: database rows, then files and logins
  await step("purge_leavers", async () => {
    const { data, error } = await admin.rpc("job_purge_leavers");
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { user_id: string; outcome: string; document_paths: string[] | null }[];
    let kept = 0;
    for (const r of rows) {
      if (r.outcome !== "purged") {
        kept++;
        continue;
      }
      if (r.document_paths?.length) await admin.storage.from("leave-documents").remove(r.document_paths);
      await admin.auth.admin.deleteUser(r.user_id);
    }
    return { ok: true, count: rows.length - kept, detail: kept ? `${kept} kept (still referenced as approver)` : undefined };
  });

  // 5. Leave balances for the current year + carry-over (safe every day)
  await step("year_balances", async () => {
    const { data, error } = await admin.rpc("job_year_balances");
    if (error) throw new Error(error.message);
    return { ok: true, count: Number(data ?? 0) };
  });

  // 6. Leave documents never attached to a request
  await step("orphan_documents", async () => {
    const { data, error } = await admin.rpc("job_orphan_documents");
    if (error) throw new Error(error.message);
    const names = ((data ?? []) as { name: string }[]).map((d) => d.name);
    if (names.length) {
      const { error: rmErr } = await admin.storage.from("leave-documents").remove(names);
      if (rmErr) throw new Error(rmErr.message);
    }
    return { ok: true, count: names.length };
  });

  const ok = Object.values(result).every((r) => r.ok);
  return NextResponse.json({ ok, ranAt: new Date().toISOString(), result }, { status: ok ? 200 : 500 });
}
