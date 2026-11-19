import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// POST: the Log out button. GET: used when a session is no longer valid
// (e.g. account deactivated) to clear it and go back to login.
async function signOutAndRedirect(request: NextRequest, notice?: string) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const url = new URL("/login", request.url);
  if (notice) url.searchParams.set("notice", notice);
  return NextResponse.redirect(url, { status: 303 });
}

export async function POST(request: NextRequest) {
  // Only accept the logout button from this site.
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return signOutAndRedirect(request, "logged-out");
}

export async function GET(request: NextRequest) {
  return signOutAndRedirect(request);
}
