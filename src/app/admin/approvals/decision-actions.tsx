"use client";

import { startTransition, useActionState, useState } from "react";
import { buttonPrimary, buttonSecondary, helpClass, textareaClass } from "@/components/ui/styles";
import { ConfirmDialog } from "@/components/ui/modal";
import { IconAlert, IconCheck, IconSpinner } from "@/components/icons";
import type { ActionState, FormAction } from "@/lib/forms";

// Approve / Reject for one request. Both ask for confirmation first.
// Rejecting needs a written reason (the database rule is unchanged: the server refuses an
// empty note too); approving may carry an optional note for the employee.
export function DecisionActions({
  action,
  kind,
  id,
  person,
  summary,
}: {
  action: FormAction;
  kind: "leave" | "correction" | "on_duty";
  id: string;
  person: string;
  summary: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, {});
  const [dialog, setDialog] = useState<null | "approved" | "rejected">(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  function close() {
    setDialog(null);
    setNoteError(null);
  }

  function confirm() {
    if (dialog === "rejected" && !note.trim()) {
      setNoteError("Write a reason. The employee will see it.");
      return;
    }
    const fd = new FormData();
    fd.set("kind", kind);
    fd.set("id", id);
    fd.set("decision", dialog ?? "approved");
    fd.set("note", note.trim());
    startTransition(() => formAction(fd));
    close();
    setNote("");
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonPrimary} onClick={() => setDialog("approved")} disabled={pending}>
          {pending ? <IconSpinner className="h-4 w-4" /> : <IconCheck className="h-4 w-4" />} Approve
        </button>
        <button type="button" className={buttonSecondary} onClick={() => setDialog("rejected")} disabled={pending}>
          Reject
        </button>
      </div>

      {state.message && !pending ? (
        <p role={state.ok ? "status" : "alert"} className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm text-brand-dark ${state.ok ? "bg-success-soft" : "bg-danger-soft"}`}>
          {state.ok ? <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />}
          {state.message}
        </p>
      ) : null}

      <ConfirmDialog
        open={dialog !== null}
        title={dialog === "rejected" ? `Reject this request from ${person}?` : `Approve this request from ${person}?`}
        description={summary}
        confirmLabel={dialog === "rejected" ? "Reject request" : "Approve request"}
        tone={dialog === "rejected" ? "danger" : "primary"}
        pending={pending}
        onCancel={close}
        onConfirm={confirm}
      >
        <label htmlFor={`note-${id}`} className="block text-sm font-medium text-ink">
          {dialog === "rejected" ? "Reason (required)" : "Note for the employee (optional)"}
        </label>
        <textarea
          id={`note-${id}`}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setNoteError(null);
          }}
          rows={3}
          maxLength={1000}
          aria-invalid={Boolean(noteError)}
          className={`${textareaClass} mt-1`}
        />
        {noteError ? <p className="mt-1 text-xs font-medium text-brand-dark">{noteError}</p> : <p className={helpClass}>The employee gets this by email and sees it in their request list.</p>}
      </ConfirmDialog>
    </div>
  );
}

