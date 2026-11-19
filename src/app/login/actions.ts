"use server";

import { redirect } from "next/navigation";
import { loginSchema } from "@/lib/auth/rules";
import { codeToInternalEmail } from "@/lib/auth/internal-email";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadActiveUser, homePathFor } from "@/lib/auth/session";

// error: a sign-in problem (wrong code/password, locked). fieldErrors: small hints under an empty or
// badly formed field. Neither is a big warning banner for things like "wrong page".
export type LoginState = { error?: string; fieldErrors?: { code?: string; password?: string }; code?: string };

export type Portal = "employee" | "admin";

const INVALID = "Invalid employee code or password.";
const INVALID_ADMIN = "Invalid admin code or password.";

function lockedMessage(until: string) {
  if (new Date(until).getFullYear() > 9000) {
    return "Too many failed attempts. Ask HR to unlock your account.";
  }
  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(until));
  return `Too many failed attempts. Try again after ${time}, or ask HR to unlock your account.`;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    code: formData.get("code") ?? "",
    password: formData.get("password") ?? "",
  });
  const typedCode = String(formData.get("code") ?? "").slice(0, 20);

  if (!parsed.success) {
    // Inline hints next to the field, not a banner. First message per field.
    const fieldErrors: NonNullable<LoginState["fieldErrors"]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if ((key === "code" || key === "password") && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { fieldErrors, code: typedCode };
  }
  const { code, password } = parsed.data;

  // Admins and employees have separate sign-in pages. A code from the other kind is refused
  // with the same plain "invalid" message, before any password is tried (so it never counts
  // as a failed attempt and reveals nothing). People use the link under the form to switch.
  const portal: Portal = formData.get("portal") === "admin" ? "admin" : "employee";
  const isAdminCode = code.startsWith("MLA-");
  if ((portal === "employee" && isAdminCode) || (portal === "admin" && !isAdminCode)) {
    return { error: portal === "admin" ? INVALID_ADMIN : INVALID, code };
  }
  const admin = createAdminClient();

  // 1. Locked? Do not even try the password.
  const { data: lockedUntil, error: lockErr } = await admin.rpc("login_lock_status", { p_code: code });
  if (lockErr) return { error: "Login is unavailable right now. Please try again.", code };
  if (lockedUntil) return { error: lockedMessage(lockedUntil as string), code };

  // 2. Check the password with Supabase Auth (sets the session cookie on success).
  const supabase = await createClient();
  const { data: signIn, error: signInErr } = await supabase.auth.signInWithPassword({
    email: codeToInternalEmail(code),
    password,
  });

  if (signInErr || !signIn.user) {
    const { data: nowLocked } = await admin.rpc("login_register_failure", { p_code: code });
    return { error: nowLocked ? lockedMessage(nowLocked as string) : portal === "admin" ? INVALID_ADMIN : INVALID, code };
  }

  await admin.rpc("login_clear_failures", { p_code: code });

  // 3. Account must be active and within its last day.
  const user = await loadActiveUser(supabase, signIn.user.id);
  if (!user) {
    await supabase.auth.signOut();
    return { error: "This account is not active. Please contact HR.", code };
  }

  redirect(homePathFor(user));
}
