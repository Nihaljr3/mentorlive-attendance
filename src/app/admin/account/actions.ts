"use server";

import { redirect } from "next/navigation";
import { createClient as createJsClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { newPasswordSchema } from "@/lib/auth/rules";
import { codeToInternalEmail } from "@/lib/auth/internal-email";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, formToObject, ok, zodFieldErrors, type ActionState } from "@/lib/forms";

const schema = z
  .object({
    current: z.string().min(1, "Enter your current password.").max(200, "That password does not look right."),
    password: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match." })
  .refine((v) => v.password !== v.current, { path: ["password"], message: "Choose a password different from your current one." });

/**
 * An admin changes their OWN password, without needing another admin.
 *  - who: always the signed-in admin (from the session, never from the form)
 *  - proof: the current password must be right. Wrong tries count towards the same
 *    lockout as logging in, so this cannot be used to guess a password.
 *  - then: all sessions end (Supabase does this on any password change), this browser is signed
 *    straight back in, and the change is recorded in the audit log (the event only, never any password).
 */
export async function changeOwnPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const parsed = schema.safeParse(formToObject(formData));
  if (!parsed.success) return zodFieldErrors(parsed.error);
  const { current, password } = parsed.data;

  const admin = createAdminClient();

  const { data: lockedUntil, error: lockErr } = await admin.rpc("login_lock_status", { p_code: me.employeeCode });
  if (lockErr) return fail("Could not check your account. Please try again.");
  if (lockedUntil) return fail("Too many wrong passwords. Try again later, or ask the other admin to unlock your account.");

  // Check the current password on a throwaway client, so this browser's session is untouched.
  const verifier = createJsClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, publicEnv().NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: verifyErr } = await verifier.auth.signInWithPassword({
    email: codeToInternalEmail(me.employeeCode),
    password: current,
  });
  if (verifyErr) {
    const { data: nowLocked } = await admin.rpc("login_register_failure", { p_code: me.employeeCode });
    return {
      ok: false,
      message: nowLocked ? "Too many wrong passwords. Your account is locked for a while." : undefined,
      fieldErrors: { current: "Your current password is not correct." },
      at: Date.now(),
    };
  }
  await admin.rpc("login_clear_failures", { p_code: me.employeeCode });

  const { error: updateErr } = await admin.auth.admin.updateUserById(me.id, { password });
  if (updateErr) return fail("Could not change the password. Please try again.");

  // Supabase ends every session of a user whose password is changed (other devices AND this one).
  // Sign this browser straight back in with the new password so the admin stays where they are.
  // If that fails for any reason, send them to the sign-in page with a clear note.
  const supabase = await createClient();
  const { error: reLoginErr } = await supabase.auth.signInWithPassword({
    email: codeToInternalEmail(me.employeeCode),
    password,
  });

  await admin.from("audit_log").insert({
    table_name: "auth.users",
    record_id: me.id,
    action: "UPDATE",
    actor_id: me.id,
    new_data: { event: "password_changed" },
  });

  if (reLoginErr) redirect("/login/admin?notice=password-changed");
  return ok("Password changed. Any other devices were signed out.");
}
