import "server-only";

// The employee code maps to a hidden Supabase Auth email.
// This address never receives mail and is never shown to the user.
const INTERNAL_EMAIL_DOMAIN = "staff.mentorlive.in";

export function codeToInternalEmail(normalizedCode: string): string {
  return `${normalizedCode.toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`;
}
