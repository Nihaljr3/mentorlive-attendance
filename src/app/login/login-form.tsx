"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";
import { FormError, inputClass, primaryButtonClass } from "@/components/auth-shell";

export function LoginForm({ notice, portal = "employee" }: { notice?: string; portal?: "employee" | "admin" }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(login, {});
  const codeError = state.fieldErrors?.code;
  const passwordError = state.fieldErrors?.password;

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {notice && !state.error ? (
        <p role="status" className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-dark">
          {notice}
        </p>
      ) : null}
      <FormError message={state.error} />
      <input type="hidden" name="portal" value={portal} />

      <div>
        <label htmlFor="code" className="text-sm font-medium text-ink">
          {portal === "admin" ? "Admin code" : "Employee code"}
        </label>
        <input
          id="code"
          name="code"
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="username"
          spellCheck={false}
          placeholder={portal === "admin" ? "MLA-0001" : "MLE-0001"}
          defaultValue={state.code}
          required
          maxLength={20}
          aria-invalid={Boolean(codeError)}
          aria-describedby={codeError ? "code-error" : undefined}
          className={`${inputClass} uppercase placeholder:normal-case`}
        />
        {codeError ? (
          <p id="code-error" className="mt-1 text-sm font-medium text-brand-dark">
            {codeError}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor="password" className="text-sm font-medium text-ink">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          aria-invalid={Boolean(passwordError)}
          aria-describedby={passwordError ? "password-error" : undefined}
          className={inputClass}
        />
        {passwordError ? (
          <p id="password-error" className="mt-1 text-sm font-medium text-brand-dark">
            {passwordError}
          </p>
        ) : null}
      </div>

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Logging in…" : "Log in"}
      </button>

      <p className="text-center text-xs text-ink-muted">
        {portal === "admin"
          ? "Forgot your password? Ask the other admin to send you a new setup link."
          : "Forgot your password? Ask HR to send you a new setup link."}
      </p>
    </form>
  );
}
