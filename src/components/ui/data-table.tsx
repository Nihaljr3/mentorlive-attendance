import { EmptyState } from "./states";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
};

// One table for the whole app. On screens from the md breakpoint it is a real table.
// Below that, pass `renderMobile` to show each row as a compact card instead; without it,
// the table scrolls sideways INSIDE its own box (the page itself never scrolls sideways).
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  renderMobile,
  caption,
  empty,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  renderMobile?: (row: T) => React.ReactNode;
  caption: string;
  empty?: React.ReactNode;
}) {
  if (!rows.length) return <>{empty ?? <EmptyState title="Nothing to show" description="No records match." />}</>;

  const align = (a?: Column<T>["align"]) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");

  return (
    <>
      <div className={`${renderMobile ? "hidden md:block" : ""} overflow-x-auto`}>
        <table className="min-w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line bg-[#fafafc]">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`whitespace-nowrap px-4 py-2.5 text-xs font-medium text-ink-muted ${align(c.align)} ${c.className ?? ""}`}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="transition hover:bg-brand-soft/40">
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 align-middle text-ink ${align(c.align)} ${c.className ?? ""}`}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {renderMobile ? (
        <ul className="divide-y divide-line md:hidden">
          {rows.map((row) => (
            <li key={rowKey(row)} className="px-4 py-3.5">
              {renderMobile(row)}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
