"use client";

import { useActionState } from "react";
import { setPassword, type SetupState } from "./actions";
import { FormError, inputClass, primaryButtonClass } from "@/components/auth-shell";

export function SetupForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<SetupState, FormData>(setPassword, {});

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormError message={state.error} />
      <input type="hidden" name="token" value={token} />

      <div>
        <label htmlFor="password" className="text-sm font-medium text-ink">
          New password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          aria-describedby="password-help password-error"
          className={inputClass}
        />
        <p id="password-help" className="mt-1 text-xs text-ink-muted">
          At least 8 characters, with a letter and a number.
        </p>
        {state.fieldErrors?.password ? (
          <p id="password-error" className="mt-1 text-sm text-brand-dark">
            {state.fieldErrors.password}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor="confirm" className="text-sm font-medium text-ink">
          Confirm password
        </label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          maxLength={72}
          aria-describedby="confirm-error"
          className={inputClass}
        />
        {state.fieldErrors?.confirm ? (
          <p id="confirm-error" className="mt-1 text-sm text-brand-dark">
            {state.fieldErrors.confirm}
          </p>
        ) : null}
      </div>

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Set password"}
      </button>
    </form>
  );
}
