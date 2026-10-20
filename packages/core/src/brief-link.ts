// D158: the brief is shared as a link (/b/<token>) instead of an email attachment.

/** 32 URL-safe characters (192 random bits): unguessable, so the link is the only way to the brief. */
export function newBriefToken(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(24));
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_");
}

export function isBriefToken(t: string): boolean {
  return /^[A-Za-z0-9_-]{32}$/.test(t);
}

export function briefUrl(appUrl: string, token: string): string {
  return `${appUrl.replace(/\/+$/, "")}/b/${token}`;
}
