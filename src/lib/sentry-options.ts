import type { ErrorEvent } from "@sentry/nextjs";

// Shared Sentry settings. Privacy first: no IP addresses, cookies, headers,
// request bodies, query strings, or user details are ever sent.
// Sentry stays off unless NEXT_PUBLIC_SENTRY_DSN is set.

export const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

const SECRET_PARAMS = /([?&](token|code|password|key|secret)=)[^&#]*/gi;

export function scrubEvent(event: ErrorEvent): ErrorEvent | null {
  delete event.user;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
    delete event.request.query_string;
    if (event.request.url) event.request.url = event.request.url.replace(SECRET_PARAMS, "$1[removed]");
  }
  for (const b of event.breadcrumbs ?? []) {
    if (typeof b.data?.url === "string") b.data.url = b.data.url.replace(SECRET_PARAMS, "$1[removed]");
  }
  return event;
}

export const sentryOptions = {
  dsn: sentryDsn,
  enabled: Boolean(sentryDsn),
  environment: process.env.NEXT_PUBLIC_APP_ENV ?? process.env.APP_ENV ?? "staging",
  sendDefaultPii: false,
  tracesSampleRate: 0, // errors only; no performance tracing
  beforeSend: scrubEvent,
};
