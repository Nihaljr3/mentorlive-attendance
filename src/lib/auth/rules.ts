import { z } from "zod";

// Login rules shared by server and browser (browser use is only for hints;
// the server always re-checks).

export const EMPLOYEE_CODE_PATTERN = /^ML[AE]-\d{4}$/;

/**
 * Clean up what the user typed so small slips still work:
 * " mle-0001 " -> "MLE-0001", "MLA-002" -> "MLA-0002", "mle1" -> "MLE-0001".
 * Anything that does not look like a code is returned upper-cased and then fails validation.
 */
export function normalizeCode(raw: string): string {
  const t = raw.trim().toUpperCase().replace(/\s+/g, "");
  const m = /^(ML[AE])[-_]?(\d{1,4})$/.exec(t);
  return m ? `${m[1]}-${m[2].padStart(4, "0")}` : t;
}

// Messages are short inline hints shown under the field (the placeholder already shows an example).
export const employeeCodeSchema = z
  .string()
  .transform(normalizeCode)
  .pipe(z.string().min(1, "Enter your code.").regex(EMPLOYEE_CODE_PATTERN, "That code does not look right."));

// Password rules (CLAUDE.md): at least 8 characters, one letter, one number.
// 72 is the most Supabase Auth (bcrypt) will use.
export const newPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use 72 characters or fewer")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/\d/, "Include at least one number");

export const loginSchema = z.object({
  code: employeeCodeSchema,
  // Not checked against the rules at login: just must be present.
  password: z.string().min(1, "Enter your password.").max(200, "That password does not look right."),
});

export const setupSchema = z
  .object({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "This setup link is not valid"),
    password: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Passwords do not match",
  });

/** How long a login lasts after the last visit. */
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
