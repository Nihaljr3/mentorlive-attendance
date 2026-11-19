import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { codeToInternalEmail } from "@/lib/auth/internal-email";

type NewEmployee = {
  full_name: string;
  contact_email: string;
  phone: string | null;
  department_id: string;
  designation: string | null;
  join_date: string;
};

/**
 * Create an EMPLOYEE login + profile. The database assigns the MLE code.
 * Only call after requireAdmin(). Admin accounts are created by the script only.
 */
export async function provisionEmployee(input: NewEmployee, actorId: string): Promise<{ userId: string; code: string }> {
  const admin = createAdminClient();

  // 1. Login account with a temporary hidden email (the code is not known yet).
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: `pending-${randomUUID()}@staff.mentorlive.in`,
    email_confirm: true,
  });
  if (createErr || !created.user) throw new Error(`Could not create login: ${createErr?.message}`);
  const userId = created.user.id;

  // 2. Profile + role together.
  const { data: code, error: provErr } = await admin.rpc("provision_profile", {
    p_user_id: userId,
    p_role_key: "employee",
    p_full_name: input.full_name,
    p_contact_email: input.contact_email,
    p_department_id: input.department_id,
    p_designation: input.designation,
    p_join_date: input.join_date,
    p_phone: input.phone,
    p_actor: actorId,
  });
  if (provErr || typeof code !== "string") {
    await admin.auth.admin.deleteUser(userId);
    throw new Error(`Could not create profile: ${provErr?.message}`);
  }

  // 3. Final hidden login email from the code.
  const { error: emailErr } = await admin.auth.admin.updateUserById(userId, {
    email: codeToInternalEmail(code),
    email_confirm: true,
  });
  if (emailErr) throw new Error(`Employee ${code} was created but the login could not be finished: ${emailErr.message}`);

  return { userId, code };
}

/** Block or allow login at the Supabase Auth level (leavers). */
export async function setLoginBlocked(userId: string, blocked: boolean) {
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: blocked ? "876000h" : "none",
  });
  if (error) throw new Error(`Could not ${blocked ? "block" : "unblock"} login: ${error.message}`);
}

/** Last login time per user id (from Supabase Auth). Emails are never returned. */
export async function lastSignIns(): Promise<Map<string, string | null>> {
  const admin = createAdminClient();
  const map = new Map<string, string | null>();
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    for (const u of data.users) map.set(u.id, u.last_sign_in_at ?? null);
    if (data.users.length < 200) break;
  }
  return map;
}
