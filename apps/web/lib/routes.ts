// Route access rules, kept pure so they are unit tested.
const PROTECTED_PREFIXES = ["/app", "/admin", "/onboarding"];

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Only same-site absolute paths are allowed as post-login redirects (no open redirect). */
export function safeNextPath(next: string | null | undefined, fallback = "/app"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  try {
    const u = new URL(next, "http://x.invalid");
    if (u.host !== "x.invalid") return fallback;
    return u.pathname + u.search;
  } catch {
    return fallback;
  }
}
