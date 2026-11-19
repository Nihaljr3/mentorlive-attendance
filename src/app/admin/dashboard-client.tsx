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
      confirm={
        absent
          ? { title: `Mark ${name} absent?`, description: "This day will be recorded as absent, with your name. You can undo it later.", confirmLabel: "Mark absent", tone: "danger" }
          : { title: `Remove the absence for ${name}?`, description: "The day goes back to Pending.", confirmLabel: "Remove absence" }
      }
    >
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="work_date" value={date} />
      <input type="hidden" name="absent" value={String(absent)} />
      <SubmitButton className={buttonSmall} pendingText="Saving…">
        {absent ? "Mark absent" : "Undo"}
      </SubmitButton>
    </ActionForm>
  );
}
