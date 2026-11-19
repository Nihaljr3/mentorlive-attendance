"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { createSetupLink } from "@/lib/auth/setup-link";
import { provisionEmployee, setLoginBlocked } from "@/lib/admin/provision";
import { employeeDetailsSchema, employeeUpdateSchema, leaverSchema, userIdSchema } from "@/lib/admin/schemas";
import { fail, formToObject, ok, zodFieldErrors, type ActionState } from "@/lib/forms";
import { formatDate, formatDateTime, todayIst } from "@/lib/dates";
import { notifySetupLink } from "@/lib/email/notify";

// Every action: check admin first, validate with Zod, user id from the session only.

export async function createEmployee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const parsed = employeeDetailsSchema.safeParse(formToObject(formData));
  if (!parsed.success) return zodFieldErrors(parsed.error);

  try {
    const { userId, code } = await provisionEmployee(parsed.data, me.id);
    const link = await createSetupLink(userId, me.id);
    const expires = formatDateTime(link.expiresAt);
    const emailed = await notifySetupLink(userId, code, link.url, expires, false);
    revalidatePath("/admin/employees");
    revalidatePath("/admin");
    return ok(`Employee ${code} created.`, {
      code,
      name: parsed.data.full_name,
      link: link.url,
      expires,
      userId,
      emailed: emailed ? "yes" : "no",
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Could not create the employee.");
  }
}

export async function updateEmployee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = employeeUpdateSchema.safeParse(formToObject(formData));
  if (!parsed.success) return zodFieldErrors(parsed.error);
  const { id, ...fields } = parsed.data;

  const supabase = await createClient(); // as the admin: RLS + audit with their id
  const { data, error } = await supabase.from("profiles").update(fields).eq("id", id).select("id");
  if (error) return fail(friendly(error.message));
  if (!data?.length) return fail("Employee not found.");

  revalidatePath("/admin/employees");
  revalidatePath(`/admin/employees/${id}`);
  return ok("Details saved.");
}

export async function setLeaverDate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const parsed = leaverSchema.safeParse(formToObject(formData));
  if (!parsed.success) return zodFieldErrors(parsed.error);
  const { id, exit_date } = parsed.data;
  if (id === me.id) return fail("You cannot mark yourself as a leaver. Ask the other admin.");

  // Past last day = blocked now. Today or later = works until the end of that day
  // (the daily job in step 8 blocks it the next morning; the app already refuses it).
  const leftAlready = exit_date !== null && exit_date < todayIst();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ exit_date, is_active: !leftAlready })
    .eq("id", id)
    .select("id");
  if (error) return fail(friendly(error.message));
  if (!data?.length) return fail("Employee not found.");

  try {
    await setLoginBlocked(id, leftAlready);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Saved, but login could not be updated.");
  }

  revalidatePath("/admin/employees");
  revalidatePath(`/admin/employees/${id}`);
  if (exit_date === null) return ok("Last working day removed. The account is active.");
  return ok(
    leftAlready
      ? `Last working day set to ${formatDate(exit_date)}. Login is blocked now.`
      : `Last working day set to ${formatDate(exit_date)}. Login stops working after that day.`,
  );
}

export async function resendSetupLink(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const parsed = userIdSchema.safeParse(formToObject(formData));
  if (!parsed.success) return fail("Invalid request.");
  const { id } = parsed.data;
  if (id === me.id) return fail("You cannot send yourself a setup link. Ask the other admin.");

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("profiles")
    .select("id, is_active, exit_date")
    .eq("id", id)
    .maybeSingle();
  if (!target) return fail("Employee not found.");
  if (!target.is_active || (target.exit_date && target.exit_date < todayIst())) {
    return fail("This account is not active.");
  }

  try {
    const link = await createSetupLink(id, me.id);
    const expires = formatDateTime(link.expiresAt);
    const { data: p } = await supabase.from("profiles").select("employee_code").eq("id", id).single();
    const emailed = await notifySetupLink(id, p?.employee_code ?? "", link.url, expires, true);
    revalidatePath(`/admin/employees/${id}`);
    return ok("New setup link created. Older links no longer work.", {
      link: link.url,
      expires,
      emailed: emailed ? "yes" : "no",
    });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Could not create the link.");
  }
}

export async function unlockAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = userIdSchema.safeParse(formToObject(formData));
  if (!parsed.success) return fail("Invalid request.");

  const supabase = await createClient();
  const { data: target } = await supabase.from("profiles").select("employee_code").eq("id", parsed.data.id).maybeSingle();
  if (!target) return fail("Employee not found.");

  const { error } = await supabase
    .from("login_lockouts")
    .update({ failed_attempts: 0, locked_until: null })
    .eq("employee_code", target.employee_code);
  if (error) return fail(friendly(error.message));

  revalidatePath(`/admin/employees/${parsed.data.id}`);
  revalidatePath("/admin/employees");
  return ok("Account unlocked. They can log in again.");
}

function friendly(message: string): string {
  if (message.includes("profiles_exit_after_join")) return "The last working day cannot be before the join date.";
  if (message.includes("cannot be changed")) return message;
  return "Could not save. Please check the details and try again.";
}
