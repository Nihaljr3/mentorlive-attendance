import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-options";

// Server and edge error reporting (Sentry). Off unless NEXT_PUBLIC_SENTRY_DSN is set.
export async function register() {
  Sentry.init(sentryOptions);
}

export const onRequestError = Sentry.captureRequestError;
