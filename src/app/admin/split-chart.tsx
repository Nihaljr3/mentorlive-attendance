// Plain SVG, no chart library: renders on the server and ships no extra JavaScript.

export type SplitSlice = { name: string; value: number; color: string };

/** One day's split: present, on leave, absent, not checked in. */
export function SplitChart({ data }: { data: SplitSlice[] }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const summary = data.map((d) => `${d.name}: ${d.value}`).join(", ");
  // Plain SVG donut: each slice is a stroked circle arc (dash length = its share of the ring).
  const r = 70;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div role="img" aria-label={`Attendance split. ${summary}`} className="relative h-48 w-48 shrink-0">
        <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
          <circle cx="100" cy="100" r={r} fill="none" stroke="#eef0f4" strokeWidth="26" />
          {total > 0
            ? data
                .filter((d) => d.value > 0)
                .map((d) => {
                  const len = (d.value / total) * circ;
                  const el = (
                    <circle
                      key={d.name}
                      cx="100"
                      cy="100"
                      r={r}
                      fill="none"
                      stroke={d.color}
                      strokeWidth="26"
                      strokeDasharray={`${Math.max(0, len - 2)} ${circ - Math.max(0, len - 2)}`}
                      strokeDashoffset={-offset}
                    />
                  );
                  offset += len;
                  return el;
                })
            : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold text-ink">{total}</span>
          <span className="text-xs text-ink-muted">expected</span>
        </div>
      </div>
      <ul className="w-full space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-ink">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} aria-hidden />
              {d.name}
            </span>
            <span className="font-semibold text-ink">
              {d.value}
              <span className="ml-1.5 text-xs font-normal text-ink-muted">{total ? `${Math.round((d.value / total) * 100)}%` : "0%"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
