import { SESSION_MAX_AGE_SECONDS } from "@/lib/auth/rules";

// Session cookies: 30 days from the last visit (refreshed on each visit),
// not readable from other sites.
export const sessionCookieOptions = {
  maxAge: SESSION_MAX_AGE_SECONDS,
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
};
