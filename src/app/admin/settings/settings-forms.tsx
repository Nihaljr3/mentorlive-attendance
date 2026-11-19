"use client";

import { ActionForm, CheckboxGroup, Field, SubmitButton } from "@/components/ui/form";
import { buttonSmall } from "@/components/ui/styles";
import type { FormAction } from "@/lib/forms";
import { DOCUMENT_TYPES, WEEKDAYS } from "@/lib/admin/settings-schemas";

export type SettingsValues = {
  office_latitude: number;
  office_longitude: number;
  geofence_radius_m: number;
  gps_max_accuracy_m: number | null;
  check_in_opens_at: string;
  late_after: string;
  lunch_start: string;
  lunch_end: string;
  required_work_minutes: number;
  working_weekdays: number[];
  lates_per_half_day_deduction: number;
  leave_carry_over_max_days: number;
  correction_window_working_days: number;
  escalation_after_working_days: number;
  document_allowed_types: string[] | null;
  document_max_mb: number | null;
  setup_link_expiry_hours: number;
  lockout_max_attempts: number;
  lockout_duration_minutes: number | null;
};

const grid = "grid gap-4 sm:grid-cols-2";

export function OfficeForm({ action, s }: { action: FormAction; s: SettingsValues }) {
  return (
    <ActionForm action={action} className="space-y-4">
      <div className={grid}>
        <Field name="office_latitude" label="Office latitude" inputMode="decimal" required defaultValue={s.office_latitude} />
        <Field name="office_longitude" label="Office longitude" inputMode="decimal" required defaultValue={s.office_longitude} />
        <Field
          name="geofence_radius_m"
          label="Check-in radius (metres)"
          type="number"
          min={10}
          max={500}
          required
          defaultValue={s.geofence_radius_m}
          help="Check-in is accepted only within this distance of the office pin. 10–500 m."
        />
        <Field
          name="gps_max_accuracy_m"
          label="Reject GPS readings less accurate than (metres)"
          type="number"
          min={5}
          max={1000}
          defaultValue={s.gps_max_accuracy_m ?? ""}
          help="Not decided yet. Leave empty for no limit until you test at the office."
        />
      </div>
      <SubmitButton>Save office</SubmitButton>
    </ActionForm>
  );
}

export function WorkingForm({ action, s }: { action: FormAction; s: SettingsValues }) {
  return (
    <ActionForm action={action} className="space-y-4">
      <div className={grid}>
        <Field name="check_in_opens_at" label="Check-in opens" type="time" required defaultValue={s.check_in_opens_at} />
        <Field
          name="late_after"
          label="On time until"
          type="time"
          required
          defaultValue={s.late_after}
          help="Check-in after this time is late (grace time)."
        />
        <Field name="lunch_start" label="Lunch starts" type="time" required defaultValue={s.lunch_start} />
        <Field name="lunch_end" label="Lunch ends" type="time" required defaultValue={s.lunch_end} help="Lunch is paid and counts as work time." />
        <Field
          name="required_work_hours"
          label="Required work per day (hours)"
          type="number"
          step={0.25}
          min={1}
          max={12}
          required
          defaultValue={s.required_work_minutes / 60}
          help="Including lunch."
        />
        <Field
          name="lates_per_half_day_deduction"
          label="Lates that deduct half a day of pay"
          type="number"
          min={1}
          max={10}
          required
          defaultValue={s.lates_per_half_day_deduction}
        />
      </div>
      <CheckboxGroup
        name="working_weekdays"
        label="Working days"
        options={[...WEEKDAYS]}
        defaultValues={s.working_weekdays.map(String)}
        help="Public holidays below are also days off."
      />
      <SubmitButton>Save working times</SubmitButton>
    </ActionForm>
  );
}

export function LeaveForm({ action, s }: { action: FormAction; s: SettingsValues }) {
  return (
    <ActionForm action={action} className="space-y-4">
      <div className={grid}>
        <Field
          name="leave_carry_over_max_days"
          label="Unused leave carried to next year (days)"
          type="number"
          step={0.5}
          min={0}
          max={18}
          required
          defaultValue={s.leave_carry_over_max_days}
        />
        <Field
          name="correction_window_working_days"
          label="Corrections allowed within (working days)"
          type="number"
          min={0}
          max={10}
          required
          defaultValue={s.correction_window_working_days}
        />
        <Field
          name="escalation_after_working_days"
          label="Escalate to backup admin after (working days)"
          type="number"
          min={1}
          max={10}
          required
          defaultValue={s.escalation_after_working_days}
        />
        <Field
          name="document_max_mb"
          label="Leave document size limit (MB)"
          type="number"
          min={1}
          max={20}
          defaultValue={s.document_max_mb ?? ""}
          help="Not decided yet. Leave empty until decided."
        />
      </div>
      <CheckboxGroup
        name="document_allowed_types"
        label="Accepted leave document types"
        options={[...DOCUMENT_TYPES]}
        defaultValues={s.document_allowed_types ?? []}
        help="Not decided yet. Uploads are built in step 7."
      />
      <SubmitButton>Save leave and approvals</SubmitButton>
    </ActionForm>
  );
}

export function LoginSettingsForm({ action, s }: { action: FormAction; s: SettingsValues }) {
  return (
    <ActionForm action={action} className="space-y-4">
      <div className={grid}>
        <Field
          name="setup_link_expiry_hours"
          label="Setup link valid for (hours)"
          type="number"
          min={1}
          max={168}
          required
          defaultValue={s.setup_link_expiry_hours}
        />
        <Field
          name="lockout_max_attempts"
          label="Lock after wrong passwords"
          type="number"
          min={3}
          max={10}
          required
          defaultValue={s.lockout_max_attempts}
        />
        <Field
          name="lockout_duration_minutes"
          label="Unlock automatically after (minutes)"
          type="number"
          min={1}
          max={1440}
          defaultValue={s.lockout_duration_minutes ?? ""}
          help="Leave empty to require an admin to unlock."
        />
      </div>
      <SubmitButton>Save login rules</SubmitButton>
    </ActionForm>
  );
}

// ---------------- Holidays ----------------

export function AddHolidayForm({ action }: { action: FormAction }) {
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
        <Field name="holiday_date" label="Date" type="date" required />
        <Field name="name" label="Holiday name" required maxLength={100} placeholder="e.g. Onam" />
        <SubmitButton pendingText="Adding…">Add holiday</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function DeleteHolidayButton({ action, id, name }: { action: FormAction; id: string; name: string }) {
  return (
    <ActionForm action={action} confirm={`Remove the holiday "${name}"?`}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton className={buttonSmall} pendingText="Removing…">
        Remove
      </SubmitButton>
    </ActionForm>
  );
}

// ---------------- Departments ----------------

export function AddDepartmentForm({ action }: { action: FormAction }) {
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field name="name" label="New department" required maxLength={100} placeholder="e.g. Academics" />
        <SubmitButton pendingText="Adding…">Add department</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function DepartmentRow({ action, d }: { action: FormAction; d: { id: string; name: string; is_active: boolean } }) {
  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-end">
      <ActionForm action={action} className="flex-1">
        <input type="hidden" name="id" value={d.id} />
        <input type="hidden" name="is_active" value={String(d.is_active)} />
        <div className="flex items-end gap-2">
          <Field name="name" label={d.is_active ? "Name" : "Name (inactive)"} required maxLength={100} defaultValue={d.name} className="flex-1" id={`dep-${d.id}`} />
          <SubmitButton className={`${buttonSmall} mb-1`}>Rename</SubmitButton>
        </div>
      </ActionForm>
      <ActionForm
        action={action}
        confirm={d.is_active ? `Deactivate "${d.name}"? It can't be chosen for new employees.` : undefined}
      >
        <input type="hidden" name="id" value={d.id} />
        <input type="hidden" name="name" value={d.name} />
        <input type="hidden" name="is_active" value={String(!d.is_active)} />
        <SubmitButton className={`${buttonSmall} mb-1`}>{d.is_active ? "Deactivate" : "Activate"}</SubmitButton>
      </ActionForm>
    </div>
  );
}
