"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fail, formToObject, ok, type ActionState } from "@/lib/forms";
import { formatDate } from "@/lib/dates";

const schema = z.object({
  user_id: z.uuid(),
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  absent: z.enum(["true", "false"]).transform((v) => v === "true"),
});

// Confirm or undo an absence. All rules (past working day, not yourself) are enforced in the database.
export async function setAbsent(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = schema.safeParse(formToObject(fd));
  if (!parsed.success) return fail("Invalid request.");
  const { user_id, work_date, absent } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_absent", { p_user: user_id, p_date: work_date, p_absent: absent });
  if (error) return fail(error.message);

  revalidatePath("/admin");
  return ok(absent ? `Marked absent for ${formatDate(work_date)}.` : `Absence removed for ${formatDate(work_date)}.`);
}
