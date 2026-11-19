"use client";

import { useState } from "react";
import { buttonPrimary } from "./styles";

// Shows a setup link with a Copy button. The link is shown only once; it is not stored.
export function CopyLink({ link, expires, name, emailed }: { link: string; expires: string; name?: string; emailed?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rounded-xl border border-brand/30 bg-brand-soft p-4">
      <p className="text-sm font-semibold text-brand-dark">
        One-time setup link{name ? ` for ${name}` : ""}
      </p>
      <p className="mt-1 text-xs text-ink-muted">
        {emailed === "yes"
          ? "Emailed to their contact email. "
          : emailed === "no"
            ? "Email could not be sent — copy the link and send it yourself (e.g. WhatsApp). "
            : "Send it to the employee (e.g. WhatsApp). "}
        Works once, until {expires} IST. It will not be shown again; you can create a new one from their page.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          readOnly
          value={link}
          aria-label="Setup link"
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 font-mono text-xs text-ink"
        />
        <button type="button" onClick={copy} className={buttonPrimary}>
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
    </div>
  );
}
