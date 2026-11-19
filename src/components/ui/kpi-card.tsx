import { cardClass } from "./styles";

export type KpiTone = "brand" | "success" | "warning" | "danger" | "neutral";

const ICON_TONES: Record<KpiTone, string> = {
  brand: "bg-brand-soft text-brand",
  success: "bg-success-soft text-[#0e6b45]",
  warning: "bg-warning-soft text-[#8a5a0b]",
  danger: "bg-danger-soft text-[#a63a31]",
  neutral: "bg-[#eef0f4] text-ink-muted",
};

// Compact statistic card: label, value, icon and one line of supporting text.
export function KpiCard({
  label,
  value,
  icon,
  hint,
  tone = "brand",
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  hint?: string;
  tone?: KpiTone;
}) {
  return (
    <div className={`${cardClass} flex items-start gap-3 p-4`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ICON_TONES[tone]}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-ink-muted">{label}</p>
        <p className="mt-0.5 text-2xl font-semibold leading-tight text-ink">{value}</p>
        {hint ? <p className="mt-0.5 text-xs text-ink-muted">{hint}</p> : null}
      </div>
    </div>
  );
}
