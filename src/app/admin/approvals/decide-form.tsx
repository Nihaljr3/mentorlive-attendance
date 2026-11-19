"use client";

import { ActionForm, useFormResult } from "@/components/ui/form";
import { buttonPrimary, buttonSecondary, inputClass } from "@/components/ui/styles";
import type { FormAction } from "@/lib/forms";

export function DecideForm({ action, kind, id }: { action: FormAction; kind: "leave" | "correction"; id: string }) {
  return (
    <ActionForm action={action} className="mt-3 space-y-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <label className="sr-only" htmlFor={`note-${id}`}>
        Note
      </label>
      <input
        id={`note-${id}`}
        name="note"
        maxLength={1000}
        placeholder="Note (required to reject)"
        className={inputClass}
      />
      <Buttons />
    </ActionForm>
  );
}

function Buttons() {
  const { pending } = useFormResult();
  return (
    <div className="flex flex-wrap gap-2">
      <button type="submit" name="decision" value="approved" disabled={pending} className={buttonPrimary}>
        Approve
      </button>
      <button type="submit" name="decision" value="rejected" disabled={pending} className={buttonSecondary}>
        Reject
      </button>
    </div>
  );
}
