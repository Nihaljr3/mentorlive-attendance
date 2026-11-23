import { z } from "zod";

// Settings form validation. The database has the same limits as a second line of defence.

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time like 09:30");
const int = (min: number, max: number, label: string) =>
  z.coerce.number({ error: `Enter ${label}` }).int(`Use a whole number`).min(min, `Use ${min} or more`).max(max, `Use ${max} or less`);
const optionalInt = (min: number, max: number, label: string) =>
  z.union([z.literal("").transform(() => null), int(min, max, label)]);

export const DOCUMENT_TYPES = [
  { value: "application/pdf", label: "PDF" },
  { value: "image/jpeg", label: "JPG" },
  { value: "image/png", label: "PNG" },
  { value: "image/heic", label: "HEIC (iPhone)" },
] as const;

export const WEEKDAYS = [
  { value: "1", label: "Mon" },
  { value: "2", label: "Tue" },
  { value: "3", label: "Wed" },
  { value: "4", label: "Thu" },
  { value: "5", label: "Fri" },
  { value: "6", label: "Sat" },
  { value: "7", label: "Sun" },
] as const;

export const officeSchema = z.object({
  office_latitude: z.coerce.number({ error: "Enter the latitude" }).min(-90).max(90),
  office_longitude: z.coerce.number({ error: "Enter the longitude" }).min(-180).max(180),
  geofence_radius_m: int(10, 500, "the radius"),
  gps_max_accuracy_m: optionalInt(5, 1000, "the accuracy limit"),
});

export const workingSchema = z
  .object({
    check_in_opens_at: time,
    late_after: time,
    lunch_start: time,
    lunch_end: time,
    required_work_hours: z.coerce
      .number({ error: "Enter the hours" })
      .min(1, "Use 1 or more")
      .max(12, "Use 12 or less")
      .refine((v) => Number.isInteger(v * 4), "Use steps of 0.25 hours (15 minutes)"),
    working_weekdays: z
      .array(z.enum(["1", "2", "3", "4", "5", "6", "7"]))
      .min(1, "Choose at least one working day"),
    lates_per_half_day_deduction: int(1, 10, "a number"),
    attendance_start_date: z
      .string()
      .trim()
      .refine((v) => v === "" || /^d{4}-d{2}-d{2}$/.test(v), "Enter a date")
      .transform((v) => (v === "" ? null : v)),
  })
  .refine((v) => v.late_after >= v.check_in_opens_at, {
    path: ["late_after"],
    message: "Must be the same as or after check-in opens",
  })
  .refine((v) => v.lunch_end > v.lunch_start, { path: ["lunch_end"], message: "Must be after lunch starts" })
  .transform(({ required_work_hours, working_weekdays, ...rest }) => ({
    ...rest,
    required_work_minutes: Math.round(required_work_hours * 60),
    working_weekdays: working_weekdays.map(Number).sort(),
  }));

export const leaveSchema = z.object({
  leave_carry_over_max_days: z.coerce
    .number({ error: "Enter the days" })
    .min(0, "Use 0 or more")
    .max(18, "Use 18 or less")
    .refine((v) => Number.isInteger(v * 2), "Use whole or half days"),
  correction_window_working_days: int(0, 10, "the days"),
  escalation_after_working_days: int(1, 10, "the days"),
  document_allowed_types: z.array(z.enum(DOCUMENT_TYPES.map((d) => d.value) as [string, ...string[]])),
  document_max_mb: optionalInt(1, 20, "the size"),
});

export const loginSettingsSchema = z.object({
  setup_link_expiry_hours: int(1, 168, "the hours"),
  lockout_max_attempts: int(3, 10, "the attempts"),
  lockout_duration_minutes: optionalInt(1, 1440, "the minutes"),
});

export const holidaySchema = z.object({
  holiday_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  name: z.string().trim().min(1, "Enter a name").max(100, "Use 100 characters or fewer"),
});

export const departmentSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(100, "Use 100 characters or fewer"),
});
