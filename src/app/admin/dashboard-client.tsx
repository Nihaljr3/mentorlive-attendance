"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/form";
import { buttonSmall } from "@/components/ui/styles";
import type { FormAction } from "@/lib/forms";

/** Re-fetches the page data every 60 seconds (today's view only). */
export function AutoRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}

export function AbsentButton({
  action,
  userId,
  date,
  absent,
  name,
}: {
  action: FormAction;
  userId: string;
  date: string;
  absent: boolean;
  name: string;
}) {
  return (
    <ActionForm
      action={action}
      confirm={absent ? `Mark ${name} absent for this day?` : `Remove the absence for ${name}? The day goes back to Pending.`}
      className="text-right"
    >
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="work_date" value={date} />
      <input type="hidden" name="absent" value={String(absent)} />
      <SubmitButton className={buttonSmall} pendingText="Saving…">
        {absent ? "Mark absent" : "Undo absent"}
      </SubmitButton>
    </ActionForm>
  );
}
