// Audit O8 (2026-11-20): routes caught errors and answered with a 4xx or 5xx without reporting them, so Sentry never
// saw a failed checkout, cancel or gate resume. A route that turns an error into an answer for the user calls this.
import * as Sentry from "@sentry/nextjs";

/**
 * Reports an error that the caller is about to hide behind a friendly answer. `where` names the place, for example
 * "billing.checkout". The log line carries the error's name only: messages can hold request data.
 * captureException(exception, { tags }) is the form in the installed @sentry/core 11.4 types (build/types/exports.d.ts);
 * docs: https://docs.sentry.io/platforms/javascript/guides/nextjs/usage/
 */
export function reportError(where: string, e: unknown): void {
  console.error(`${where}: ${e instanceof Error ? e.name : "error"}`);
  Sentry.captureException(e, { tags: { where } });
}
