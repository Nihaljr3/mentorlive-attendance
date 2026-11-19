"use server";

import { redirect } from "next/navigation";
import { setupSchema } from "@/lib/auth/rules";
import { hashSetupToken } from "@/lib/auth/setup-link";
import { createAdminClient } from "@/lib/supabase/admin";

export type SetupState = { error?: string; fieldErrors?: { password?: string; confirm?: string } };

const LINK_INVALID = "This setup link has expired or was already used. Ask HR for a new link.";

export async function setPassword(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const parsed = setupSchema.safeParse({
    token: formData.get("token") ?? "",
    password: formData.get("password") ?? "",
    confirm: formData.get("confirm") ?? "",
  });

  if (!parsed.success) {
    const fieldErrors: SetupState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (key === "token") return { error: LINK_INVALID };
      if ((key === "password" || key === "confirm") && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { fieldErrors };
  }

  const { token, password } = parsed.data;
  const tokenHash = hashSetupToken(token);
  const admin = createAdminClient();

  // The link is the only proof of identity here: check it is still valid.
  const { data: rows, error: lookupErr } = await admin.rpc("setup_token_lookup", { p_token_hash: tokenHash });
  if (lookupErr) return { error: "Something went wrong. Please try again." };
  const target = (rows as { user_id: string; employee_code: string }[] | null)?.[0];
  if (!target) return { error: LINK_INVALID };

  // Use the link up first, so it can never set a password twice.
  const { data: consumedUserId } = await admin.rpc("setup_token_consume", { p_token_hash: tokenHash });
  if (consumedUserId !== target.user_id) return { error: LINK_INVALID };

  const { error: updateErr } = await admin.auth.admin.updateUserById(target.user_id, { password });
  if (updateErr) {
    // The link is used up; HR must send a new one. The password itself is never logged.
    return { error: "Your password could not be saved. Ask HR for a new setup link." };
  }

  redirect(target.employee_code.startsWith("MLA-") ? "/login/admin?notice=password-set" : "/login?notice=password-set");
}
