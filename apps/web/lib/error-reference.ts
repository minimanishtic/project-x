// The line an error page shows so a user can tell us what happened. Found on staging, 2026-11-21: Manish saw
// "Something went wrong" in his browser, nothing was logged on the server, and the page gave him nothing to pass on.
const MAX_MESSAGE = 150;

/**
 * One short line: the kind of error, its first words, the server's reference number when there is one, and the page.
 * No stack trace, and no email address (an error message can quote what the user typed).
 */
export function errorReference(error: { name?: string; message?: string; digest?: string } | null | undefined, path: string): string {
  const name = error?.name?.trim() || "Error";
  const text = (error?.message ?? "").replace(/\s+/g, " ").replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "(address removed)").trim();
  const message = text.length > MAX_MESSAGE ? `${text.slice(0, MAX_MESSAGE).trimEnd()}...` : text;
  const where = [error?.digest ? `ref ${error.digest}` : "", path ? `on ${path}` : ""].filter(Boolean).join(", ");
  return `${name}${message ? `: ${message}` : ""}${where ? ` (${where})` : ""}`;
}
