"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fail, formToObject, ok, type ActionState } from "@/lib/forms";

const schema = z.object({
  kind: z.enum(["leave", "correction"]),
  id: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  note: z
    .string()
    .trim()
    .max(1000, "Use 1000 characters or fewer")
    .transform((v) => (v === "" ? null : v)),
});

// Approve or reject. The database takes the decider from the session, blocks deciding
// your own request, and applies the effects (On leave days / corrected times).
export async function decideRequest(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = schema.safeParse(formToObject(fd));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid request.");
  const { kind, id, decision, note } = parsed.data;
  if (decision === "rejected" && !note) return fail("Add a note explaining why it was rejected.");

  const supabase = await createClient();
  const table = kind === "leave" ? "leave_requests" : "correction_requests";
  const { data, error } = await supabase
    .from(table)
    .update({ status: decision, decision_note: note })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail("This request is no longer pending, or it is your own request.");

  revalidatePath("/admin/approvals");
  revalidatePath("/admin");
  return ok(decision === "approved" ? "Approved." : "Rejected.");
}
