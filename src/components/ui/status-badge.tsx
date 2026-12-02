import { STATUS_LABEL, type DayStatus } from "@/lib/attendance";

// One badge for every status in the app. Colour is never the only signal: each badge
// has a dot AND a text label. Text is always dark for contrast (never white on colour).
export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const TONES: Record<Tone, { wrap: string; dot: string }> = {
  success: { wrap: "bg-success-soft text-brand-dark", dot: "bg-success" },
  warning: { wrap: "bg-warning-soft text-brand-dark", dot: "bg-warning" },
  danger: { wrap: "bg-danger-soft text-brand-dark", dot: "bg-danger" },
  info: { wrap: "bg-brand-soft text-brand-dark", dot: "bg-brand" },
  neutral: { wrap: "bg-[#eef0f4] text-ink", dot: "bg-ink-muted" },
};

export function StatusBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const t = TONES[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${t.wrap}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} aria-hidden />
      {children}
    </span>
  );
}

/** Attendance status for a day. `today` changes the wording of the in-progress states. */
export function AttendanceBadge({ status, today = false }: { status: string | null; today?: boolean }) {
  if (!status) return <StatusBadge tone="neutral">—</StatusBadge>;
  if (today && status === "incomplete") return <StatusBadge tone="success">Checked in</StatusBadge>;
  if (today && (status === "pending" || status === "not_yet")) return <StatusBadge tone="neutral">Not checked in</StatusBadge>;
  const tone: Tone =
    status === "present"
      ? "success"
      : status === "late" || status === "pending" || status === "incomplete"
        ? "warning"
        : status === "absent"
          ? "danger"
          : status === "on_leave" || status === "half_day_leave" || status === "on_duty"
            ? "info"
            : "neutral";
  return <StatusBadge tone={tone}>{STATUS_LABEL[status as DayStatus] ?? (status === "not_yet" ? "Not yet" : status)}</StatusBadge>;
}

/** Request status (leave / correction). */
export function RequestBadge({ status }: { status: string }) {
  const tone: Tone = status === "approved" ? "success" : status === "rejected" ? "danger" : status === "pending" ? "warning" : "neutral";
  return <StatusBadge tone={tone}>{status.charAt(0).toUpperCase() + status.slice(1)}</StatusBadge>;
}
