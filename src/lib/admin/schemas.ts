import { z } from "zod";

// Server-side validation for admin forms (every input is re-checked here).

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .transform((v) => (v === "" ? null : v));

export const employeeDetailsSchema = z.object({
  full_name: z.string().trim().min(1, "Enter the full name").max(120, "Use 120 characters or fewer"),
  contact_email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
  phone: optionalText(20).refine((v) => v === null || /^[0-9+\-\s()]{6,20}$/.test(v), "Enter a valid phone number"),
  department_id: z.uuid("Choose a department"),
  designation: optionalText(100),
  join_date: ymd,
});

export const employeeUpdateSchema = employeeDetailsSchema.extend({ id: z.uuid() });

export const leaverSchema = z.object({
  id: z.uuid(),
  exit_date: z.union([ymd, z.literal("")]).transform((v) => (v === "" ? null : v)),
});

export const userIdSchema = z.object({ id: z.uuid() });
