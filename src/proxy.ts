import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { publicEnvProblems } from "@/lib/env";

export async function proxy(request: NextRequest) {
  // A deployment built without its Supabase settings (for example a Vercel Preview when the
  // variables are only set for Production) would otherwise answer every page with a bare
  // "Internal Server Error". Say what is missing instead (setting names only, never values).
  const problems = publicEnvProblems();
  if (problems.length) {
    return new NextResponse(
      `This deployment is missing settings: ${problems.join("; ")}.\n` +
        "Add them in Vercel > Project > Settings > Environment Variables for this environment (Production / Preview), then redeploy.",
      { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } },
    );
  }
  return updateSession(request);
}

export const config = {
  // Everything except static files and images.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|registerSW.js|brand/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt|xml|webmanifest)$).*)",
  ],
};
