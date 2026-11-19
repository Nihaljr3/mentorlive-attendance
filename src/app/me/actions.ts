"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type PunchResult = {
  ok: boolean;
  error?: string;
  kind?: "check_in" | "check_out";
  at?: string;
  status?: string;
  is_late?: boolean;
  is_early_departure?: boolean;
  worked_minutes?: number | null;
  distance_m?: number;
  limit_m?: number;
  accuracy_m?: number;
  opens_at?: string;
  holiday?: string;
};

const punchSchema = z.object({
  kind: z.enum(["check_in", "check_out"]),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  accuracy: z.number().finite().min(0).max(100000),
});

/**
 * Check in / check out. The browser only supplies the GPS reading.
 * Who: from the session. When: the database server clock.
 * Whether it is allowed (distance, accuracy, time, day): decided by the database.
 */
export async function punch(input: unknown): Promise<PunchResult> {
  await requireUser();
  const parsed = punchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_location" };
  const { kind, latitude, longitude, accuracy } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("attendance_punch", {
    p_kind: kind,
    p_latitude: latitude,
    p_longitude: longitude,
    p_accuracy_m: accuracy,
  });
  if (error) return { ok: false, error: "server" };

  revalidatePath("/me");
  return data as PunchResult;
}
