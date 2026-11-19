// Simple, accessible email layout in MENTORLIVE colours.
// Keep emails short; only name, dates and type — no other personal details.

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function renderEmail({
  heading,
  lines,
  button,
  footer,
}: {
  heading: string;
  lines: string[];
  button?: { label: string; url: string };
  footer?: string;
}): { html: string; text: string } {
  const paras = lines.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#1f1b2d">${esc(l)}</p>`).join("");
  const btn = button
    ? `<p style="margin:20px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#512b81;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:8px">${esc(button.label)}</a></p>`
    : "";
  const foot = `<p style="margin:24px 0 0;font-size:12px;color:#5c566a">${esc(footer ?? "MENTORLIVE Attendance · Mampad, Kerala. This is an automatic message.")}</p>`;

  const html = `<!doctype html><html><body style="margin:0;background:#f3eef9;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:12px" cellpadding="0" cellspacing="0">
<tr><td style="background:#512b81;border-radius:12px 12px 0 0;padding:14px 20px;color:#ffffff;font-weight:700;font-size:16px">MENTORLIVE Attendance</td></tr>
<tr><td style="padding:20px">
<h1 style="margin:0 0 14px;font-size:20px;color:#512b81">${esc(heading)}</h1>${paras}${btn}${foot}
</td></tr></table></td></tr></table></body></html>`;

  const text = [heading, "", ...lines, ...(button ? ["", `${button.label}: ${button.url}`] : []), "", footer ?? "MENTORLIVE Attendance"].join("\n");
  return { html, text };
}
