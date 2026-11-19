"use client";

import { IconChevronLeft, IconChevronRight, IconSearch } from "@/components/icons";
import { inputClass } from "./styles";

// Controlled search box, dropdown filter and pager for lists that filter in the browser.

export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
  label = "Search",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
}) {
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-xs">
      <label className="sr-only" htmlFor="list-search">
        {label}
      </label>
      <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
      <input
        id="list-search"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputClass} pl-9`}
        autoComplete="off"
      />
    </div>
  );
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block min-w-0 text-sm">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={`${inputClass} pr-8 sm:w-44`}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function paginate<T>(rows: T[], page: number, pageSize: number) {
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safe = Math.min(Math.max(1, page), pageCount);
  return { rows: rows.slice((safe - 1) * pageSize, safe * pageSize), page: safe, pageCount, total: rows.length };
}

export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  if (total <= pageSize) {
    return <p className="border-t border-line px-4 py-3 text-xs text-ink-muted">{total} {total === 1 ? "result" : "results"}</p>;
  }
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn =
    "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
      <p className="text-xs text-ink-muted">
        Showing {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <IconChevronLeft />
        </button>
        <span className="text-xs text-ink-muted">
          Page {page} of {pageCount}
        </span>
        <button type="button" className={btn} onClick={() => onPage(page + 1)} disabled={page >= pageCount} aria-label="Next page">
          <IconChevronRight />
        </button>
      </div>
    </div>
  );
}
