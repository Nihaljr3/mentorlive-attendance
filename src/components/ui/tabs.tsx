import Link from "next/link";

// Tabs that are plain links (the page reads the active tab from the URL), so they work
// without JavaScript and keep their state on reload.
export function LinkTabs({
  items,
  active,
  label,
}: {
  items: { key: string; label: string; href: string; count?: number }[];
  active: string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Link
            key={it.key}
            href={it.href}
            aria-current={on ? "page" : undefined}
            className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              on ? "border-brand text-brand" : "border-transparent text-ink-muted hover:text-ink"
            }`}
          >
            {it.label}
            {it.count !== undefined ? (
              <span className={`rounded-full px-2 py-0.5 text-xs ${on ? "bg-brand-soft text-brand" : "bg-[#eef0f4] text-ink-muted"}`}>
                {it.count}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
