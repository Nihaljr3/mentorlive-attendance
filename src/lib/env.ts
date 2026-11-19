import { z } from "zod";

// Public values: safe to use in the browser.
// NEXT_PUBLIC_* must be read with literal names so Next.js can inline them.
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .trim()
    .regex(/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i, "must look like https://xxxx.supabase.co"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().trim().min(20, "missing or too short"),
  NEXT_PUBLIC_APP_URL: z.url().optional(),
});

export type PublicEnv = z.infer<typeof publicSchema>;

function readPublicEnv() {
  return publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
  });
}

// Names of settings that are missing or wrong (never their values).
export function publicEnvProblems(): string[] {
  const result = readPublicEnv();
  if (result.success) return [];
  return result.error.issues.map((i) => `${String(i.path[0])}: ${i.message}`);
}

let cached: PublicEnv | null = null;

// Returns validated public settings, or throws a clear error naming the bad setting.
export function publicEnv(): PublicEnv {
  if (!cached) {
    const result = readPublicEnv();
    if (!result.success) {
      throw new Error(`Invalid settings in .env.local: ${publicEnvProblems().join("; ")}`);
    }
    cached = result.data;
  }
  return cached;
}
