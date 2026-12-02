"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, zodFieldErrors, type ActionState } from "@/lib/forms";
import { formatDate, todayIst } from "@/lib/dates";
import { notifyRequestSubmitted } from "@/lib/email/notify";
import { onDutyWhen } from "@/lib/on-duty";

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const hm = z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time")]);

const leaveSchema = z
  .object({
    leave_type_id: z.uuid("Choose a leave type"),
    start_date: ymd,
    end_date: z.union([z.literal(""), ymd]),
    is_half_day: z.enum(["on", ""]).transform((v) => v === "on"),
    half_day_session: z.union([z.literal(""), z.enum(["morning", "afternoon"])]),
    reason: z.string().trim().min(1, "Enter a reason").max(1000, "Use 1000 characters or fewer"),
  })
  .refine((v) => !v.is_half_day || v.half_day_session !== "", { path: ["half_day_session"], message: "Choose morning or afternoon" })
  .transform((v) => ({
    ...v,
    end_date: v.is_half_day || v.end_date === "" ? v.start_date : v.end_date,
    half_day_session: v.is_half_day ? (v.half_day_session as "morning" | "afternoon") : null,
  }))
  .refine((v) => v.end_date >= v.start_date, { path: ["end_date"], message: "Must be on or after the start date" })
  .refine((v) => v.start_date >= todayIst(), { path: ["start_date"], message: "Past dates are not allowed" });

const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic" };

export async function submitLeave(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireUser();
  const parsed = leaveSchema.safeParse({
    leave_type_id: fd.get("leave_type_id") ?? "",
    start_date: fd.get("start_date") ?? "",
    end_date: fd.get("end_date") ?? "",
    is_half_day: fd.get("is_half_day") ?? "",
    half_day_session: fd.get("half_day_session") ?? "",
    reason: fd.get("reason") ?? "",
  });
  if (!parsed.success) return zodFieldErrors(parsed.error);

  const supabase = await createClient();

  // Optional document: check type and size against the admin settings.
  let documentPath: string | null = null;
  const file = fd.get("document");
  if (file instanceof File && file.size > 0) {
    const { data: s } = await supabase.from("settings").select("document_allowed_types, document_max_mb").single();
    const allowed: string[] = s?.document_allowed_types ?? [];
    const maxMb: number | null = s?.document_max_mb ?? null;
    if (!allowed.includes(file.type) || !EXT[file.type]) {
      return { ...fail("This file type is not accepted."), fieldErrors: { document: "Use PDF, JPG or PNG" } };
    }
    if (maxMb && file.size > maxMb * 1024 * 1024) {
      return { ...fail(`The file is larger than ${maxMb} MB.`), fieldErrors: { document: `Max ${maxMb} MB` } };
    }
    documentPath = `${me.id}/${randomUUID()}.${EXT[file.type]}`; // own folder (storage RLS)
    const { error: upErr } = await supabase.storage
      .from("leave-documents")
      .upload(documentPath, file, { contentType: file.type, upsert: false });
    if (upErr) return fail("The document could not be uploaded. Please try again.");
  }

  const { half_day_session, ...rest } = parsed.data;
  const { error } = await supabase.from("leave_requests").insert({
    ...rest,
    half_day_session,
    user_id: me.id, // RLS also requires this to be the session user
    document_path: documentPath,
    days: 0, // recalculated by the database
  });
  if (error) return fail(error.message);

  const { data: t } = await supabase.from("leave_types").select("name").eq("id", rest.leave_type_id).single();
  const when = parsed.data.is_half_day
    ? `${formatDate(rest.start_date)} (${half_day_session} half)`
    : rest.start_date === rest.end_date
      ? formatDate(rest.start_date)
      : `${formatDate(rest.start_date)} – ${formatDate(rest.end_date)}`;
  await notifyRequestSubmitted("leave", me.id, `${t?.name ?? "Leave"}, ${when}`);

  revalidatePath("/me/requests");
  return ok("Leave request sent for approval.");
}

const correctionSchema = z
  .object({
    work_date: ymd,
    check_in: hm,
    check_out: hm,
    reason: z.string().trim().min(1, "Enter a reason").max(1000, "Use 1000 characters or fewer"),
  })
  .refine((v) => v.check_in !== "" || v.check_out !== "", { path: ["check_out"], message: "Enter a check-in or check-out time" })
  .refine((v) => v.check_in === "" || v.check_out === "" || v.check_out > v.check_in, {
    path: ["check_out"],
    message: "Must be after the check-in time",
  })
  .refine((v) => v.work_date <= todayIst(), { path: ["work_date"], message: "Future dates are not allowed" });

export async function submitCorrection(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireUser();
  const parsed = correctionSchema.safeParse({
    work_date: fd.get("work_date") ?? "",
    check_in: fd.get("check_in") ?? "",
    check_out: fd.get("check_out") ?? "",
    reason: fd.get("reason") ?? "",
  });
  if (!parsed.success) return zodFieldErrors(parsed.error);
  const { work_date, check_in, check_out, reason } = parsed.data;
  const ist = (t: string) => (t ? `${work_date}T${t}:00+05:30` : null);

  const supabase = await createClient();
  const { error } = await supabase.from("correction_requests").insert({
    user_id: me.id,
    work_date,
    requested_check_in_at: ist(check_in),
    requested_check_out_at: ist(check_out),
    reason,
  });
  if (error) return fail(error.message);

  const times = [check_in && `check-in ${check_in}`, check_out && `check-out ${check_out}`].filter(Boolean).join(", ");
  await notifyRequestSubmitted("correction", me.id, `${formatDate(work_date)}: ${times}`);

  revalidatePath("/me/requests");
  return ok("Correction sent for approval.");
}

const onDutySchema = z
  .object({
    duty_type_id: z.uuid("Choose an on duty type"),
    unit: z.enum(["days", "hours"], "Choose days or hours"),
    start_date: ymd,
    end_date: z.union([z.literal(""), ymd]),
    start_time: hm,
    end_time: hm,
    reason: z.string().trim().min(1, "Enter a reason").max(1000, "Use 1000 characters or fewer"),
  })
  .refine((v) => v.unit === "days" || v.start_time !== "", { path: ["start_time"], message: "Enter the start time" })
  .refine((v) => v.unit === "days" || v.end_time !== "", { path: ["end_time"], message: "Enter the end time" })
  .refine((v) => v.unit === "days" || v.start_time === "" || v.end_time === "" || v.end_time > v.start_time, {
    path: ["end_time"],
    message: "Must be after the start time",
  })
  .transform((v) => ({
    ...v,
    end_date: v.unit === "hours" || v.end_date === "" ? v.start_date : v.end_date,
    start_time: v.unit === "hours" ? v.start_time : null,
    end_time: v.unit === "hours" ? v.end_time : null,
  }))
  .refine((v) => v.end_date >= v.start_date, { path: ["end_date"], message: "Must be on or after the start date" });

// On duty: work away from the office (client visit, meeting...). The database checks the
// dates (past dates only within the correction window), overlaps, and works out days/hours.
export async function submitOnDuty(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireUser();
  const parsed = onDutySchema.safeParse({
    duty_type_id: fd.get("duty_type_id") ?? "",
    unit: fd.get("unit") ?? "",
    start_date: fd.get("start_date") ?? "",
    end_date: fd.get("end_date") ?? "",
    start_time: fd.get("start_time") ?? "",
    end_time: fd.get("end_time") ?? "",
    reason: fd.get("reason") ?? "",
  });
  if (!parsed.success) return zodFieldErrors(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("on_duty_requests").insert({
    user_id: me.id, // RLS also requires this to be the session user
    duty_type_id: v.duty_type_id,
    unit: v.unit,
    start_date: v.start_date,
    end_date: v.end_date,
    start_time: v.start_time,
    end_time: v.end_time,
    reason: v.reason,
  });
  if (error) return fail(error.message);

  const { data: t } = await supabase.from("on_duty_types").select("name").eq("id", v.duty_type_id).single();
  await notifyRequestSubmitted("on_duty", me.id, `${t?.name ?? "On duty"}, ${onDutyWhen(v)}`);

  revalidatePath("/me/requests");
  return ok("On duty request sent for approval.");
}

export async function cancelRequest(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = z.object({ kind: z.enum(["leave", "correction", "on_duty"]), id: z.uuid() }).safeParse({
    kind: fd.get("kind"),
    id: fd.get("id"),
  });
  if (!parsed.success) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_my_request", { p_kind: parsed.data.kind, p_id: parsed.data.id });
  if (error) return fail(error.message);
  revalidatePath("/me/requests");
  return ok("Request cancelled.");
}
