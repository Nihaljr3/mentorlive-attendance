import "server-only";
import { z } from "zod";

// Server-only values. Importing this file from browser code fails the build.
const serverSchema = z.object({
  APP_ENV: z.enum(["staging", "production"]).default("staging"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().min(20, "missing or too short"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  CRON_SECRET: z.string().min(32, "must be at least 32 characters").optional(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

function readServerEnv() {
  return serverSchema.safeParse({
    APP_ENV: process.env.APP_ENV || undefined,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
    EMAIL_FROM: process.env.EMAIL_FROM || undefined,
    SENTRY_DSN: process.env.SENTRY_DSN || undefined,
    CRON_SECRET: process.env.CRON_SECRET || undefined,
  });
}

// Names of settings that are missing or wrong (never their values).
export function serverEnvProblems(): string[] {
  const result = readServerEnv();
  if (result.success) return [];
  return result.error.issues.map((i) => `${String(i.path[0])}: ${i.message}`);
}

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (!cached) {
    const result = readServerEnv();
    if (!result.success) {
      throw new Error(`Invalid settings in .env.local: ${serverEnvProblems().join("; ")}`);
    }
    cached = result.data;
  }
  return cached;
}
