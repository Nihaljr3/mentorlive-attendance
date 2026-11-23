import { cardClass } from "./styles";
import { EmptyState } from "./states";
import { IconTrend } from "@/components/icons";

// Card around a chart: title, one line saying what it shows, the chart, optional footnote.
// If there is no data the card says so instead of drawing an empty axis.
export function ChartContainer({
  title,
  description,
  hasData = true,
  footnote,
  children,
}: {
  title: string;
  description?: string;
  hasData?: boolean;
  footnote?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${cardClass} p-4 sm:p-5`}>
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {description ? <p className="mt-0.5 text-sm text-ink-muted">{description}</p> : null}
      <div className="mt-4">
        {hasData ? children : <EmptyState icon={<IconTrend />} title="No data yet" description="This chart fills in as attendance is recorded." />}
      </div>
      {footnote ? <p className="mt-3 text-xs text-ink-muted">{footnote}</p> : null}
    </section>
  );
}
