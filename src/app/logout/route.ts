import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loadActiveUser } from "@/lib/auth/session";

// POST: the Log out button. GET: used when a session is no longer valid
// (e.g. account deactivated) to clear it and go back to login.
// Admins land on the admin sign-in, everyone else on the employee sign-in.
async function signOutAndRedirect(request: NextRequest, notice?: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user ? await loadActiveUser(supabase, data.user.id) : null;
  await supabase.auth.signOut();
  const url = new URL(user?.isAdmin ? "/login/admin" : "/login", request.url);
  if (notice) url.searchParams.set("notice", notice);
  return NextResponse.redirect(url, { status: 303 });
}

export async function POST(request: NextRequest) {
  // Only accept the logout button from this site.
  // Compare hosts with the host the browser used (x-forwarded-host on Vercel):
  // nextUrl.origin can name the deployment URL instead of the alias the
  // person opened, which wrongly blocked logout on preview links.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let originHost: string | null = null;
  try {
    originHost = origin ? new URL(origin).host : null;
  } catch {
    originHost = "invalid";
  }
  if (originHost && originHost !== host) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return signOutAndRedirect(request, "logged-out");
}

export async function GET(request: NextRequest) {
  return signOutAndRedirect(request);
}
