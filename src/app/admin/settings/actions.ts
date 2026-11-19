"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fail, formToObject, ok, zodFieldErrors, type ActionState } from "@/lib/forms";
import {
  departmentSchema,
  holidaySchema,
  leaveSchema,
  loginSettingsSchema,
  officeSchema,
  workingSchema,
} from "@/lib/admin/settings-schemas";

// All writes go through the admin's own session: RLS allows admins only,
// and the audit log records who changed what.

async function saveSettings(schema: z.ZodType, formData: FormData, multi: string[] = []): Promise<ActionState> {
  await requireAdmin();
  const parsed = schema.safeParse(formToObject(formData, multi));
  if (!parsed.success) return zodFieldErrors(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("settings")
    .update(parsed.data as Record<string, unknown>)
    .eq("id", true)
    .select("id");
  if (error) return fail("Could not save. Please check the values.");
  if (!data?.length) return fail("Not allowed.");
  revalidatePath("/admin/settings");
  return ok("Saved.");
}

export async function saveOffice(_p: ActionState, fd: FormData) {
  return saveSettings(officeSchema, fd);
}
export async function saveWorking(_p: ActionState, fd: FormData) {
  return saveSettings(workingSchema, fd, ["working_weekdays"]);
}
export async function saveLeave(_p: ActionState, fd: FormData) {
  return saveSettings(leaveSchema, fd, ["document_allowed_types"]);
}
export async function saveLogin(_p: ActionState, fd: FormData) {
  return saveSettings(loginSettingsSchema, fd);
}

// ---------------- Holidays ----------------

export async function addHoliday(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = holidaySchema.safeParse(formToObject(fd));
  if (!parsed.success) return zodFieldErrors(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("holidays").insert(parsed.data);
  if (error) {
    return error.code === "23505"
      ? { ...fail("There is already a holiday on that date."), fieldErrors: { holiday_date: "Already a holiday" } }
      : fail("Could not add the holiday.");
  }
  revalidatePath("/admin/settings");
  return ok(`Holiday added: ${parsed.data.name}.`);
}

export async function deleteHoliday(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = z.object({ id: z.uuid() }).safeParse(formToObject(fd));
  if (!parsed.success) return fail("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("holidays").delete().eq("id", parsed.data.id).select("id");
  if (error || !data?.length) return fail("Could not remove the holiday.");
  revalidatePath("/admin/settings");
  return ok("Holiday removed.");
}

// ---------------- Departments (deactivate, never delete) ----------------

export async function addDepartment(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = departmentSchema.safeParse(formToObject(fd));
  if (!parsed.success) return zodFieldErrors(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("departments").insert(parsed.data);
  if (error) {
    return error.code === "23505"
      ? { ...fail("A department with that name already exists."), fieldErrors: { name: "Already exists" } }
      : fail("Could not add the department.");
  }
  revalidatePath("/admin/settings");
  return ok(`Department added: ${parsed.data.name}.`);
}

export async function updateDepartment(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = departmentSchema
    .extend({ id: z.uuid(), is_active: z.enum(["true", "false"]).transform((v) => v === "true") })
    .safeParse(formToObject(fd));
  if (!parsed.success) return zodFieldErrors(parsed.error);
  const { id, ...fields } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("departments").update(fields).eq("id", id).select("id");
  if (error) {
    return error.code === "23505" ? fail("A department with that name already exists.") : fail("Could not save.");
  }
  if (!data?.length) return fail("Department not found.");
  revalidatePath("/admin/settings");
  return ok(fields.is_active ? "Saved." : "Department deactivated. Existing employees keep it; it can't be chosen for new ones.");
}
