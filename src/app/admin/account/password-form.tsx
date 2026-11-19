"use client";

import { ActionForm, Field, SubmitButton } from "@/components/ui/form";
import type { FormAction } from "@/lib/forms";

export function PasswordForm({ action }: { action: FormAction }) {
  return (
    <ActionForm action={action} resetOnSuccess className="max-w-md space-y-4">
      <Field name="current" label="Current password" type="password" autoComplete="current-password" required maxLength={200} />
      <Field
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        maxLength={72}
        help="At least 8 characters, with a letter and a number."
      />
      <Field name="confirm" label="Confirm new password" type="password" autoComplete="new-password" required maxLength={72} />
      <SubmitButton pendingText="Changing…">Change password</SubmitButton>
    </ActionForm>
  );
}
