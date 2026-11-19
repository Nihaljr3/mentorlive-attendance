import { NextResponse } from "next/server";
import { publicEnv, publicEnvProblems } from "@/lib/env";
import { serverEnvProblems } from "@/lib/env.server";

export const dynamic = "force-dynamic";

// GET /api/health
// Public, read-only. Confirms the app is running and can reach Supabase.
// Never returns secret values or user data; only the NAMES of bad settings.
export async function GET() {
  const problems = [...publicEnvProblems(), ...serverEnvProblems()];

  let supabase: "ok" | "unreachable" | "rejected" | "not checked" = "not checked";

  if (publicEnvProblems().length === 0) {
    try {
      const env = publicEnv();
      const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")}/auth/v1/health`, {
        headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      supabase = res.ok ? "ok" : "rejected";
      if (!res.ok) problems.push(`Supabase answered ${res.status}: check the URL and anon key`);
    } catch {
      supabase = "unreachable";
      problems.push("Could not reach Supabase: check the URL and your internet");
    }
  }

  const healthy = problems.length === 0 && supabase === "ok";

  return NextResponse.json(
    {
      status: healthy ? "ok" : "needs attention",
      environment: process.env.APP_ENV === "production" ? "production" : "staging",
      supabase,
      problems,
      time: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
}
