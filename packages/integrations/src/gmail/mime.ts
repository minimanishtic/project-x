// RFC 5322 message with an optional PDF attachment (RFC 2045/2046 multipart/mixed), encoded for the Gmail `raw` field.
// Header values with non-ASCII text use RFC 2047 encoded-words; bodies are base64 so long lines and UTF-8 are safe.

export interface MimeInput {
  from: string;
  to: string;
  subject: string;
  text: string;
  /** Our own RFC Message-ID, e.g. <uuid@domain>. Gmail's send response has no headers and messages.get needs a
   * restricted scope, so we set it ourselves to thread follow-ups. Whether Gmail keeps it: not verified (D80). */
  messageId?: string | null;
  /** RFC Message-ID of the email this one follows up, for In-Reply-To and References (same thread). */
  inReplyTo?: string | null;
  references?: string[];
  attachment?: { filename: string; contentType: string; data: Uint8Array } | null;
  /** Fixed boundary for tests; random otherwise. */
  boundary?: string;
}

const CRLF = "\r\n";

function encodeHeader(v: string): string {
  const clean = v.replace(/[\r\n]+/g, " ");
  return /^[\x20-\x7e]*$/.test(clean) ? clean : `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function b64Lines(data: Uint8Array | string): string {
  const s = Buffer.from(typeof data === "string" ? Buffer.from(data, "utf8") : data).toString("base64");
  return s.replace(/.{1,76}/g, (l) => l + CRLF).trimEnd();
}

function safeFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, "").slice(0, 120) || "attachment.pdf";
}

export function buildMime(m: MimeInput): string {
  const headers = [
    `From: ${encodeHeader(m.from)}`,
    `To: ${encodeHeader(m.to)}`,
    `Subject: ${encodeHeader(m.subject)}`,
    "MIME-Version: 1.0",
  ];
  if (m.messageId) headers.push(`Message-ID: ${m.messageId}`);
  if (m.inReplyTo) {
    headers.push(`In-Reply-To: ${m.inReplyTo}`);
    headers.push(`References: ${[...(m.references ?? []), m.inReplyTo].filter((v, i, a) => a.indexOf(v) === i).join(" ")}`);
  }
  const textPart = [`Content-Type: text/plain; charset="UTF-8"`, "Content-Transfer-Encoding: base64", "", b64Lines(m.text)].join(CRLF);
  if (!m.attachment) return [...headers, textPart].join(CRLF) + CRLF;
  const boundary = m.boundary ?? `px_${crypto.randomUUID().replace(/-/g, "")}`;
  const name = safeFilename(m.attachment.filename);
  return (
    [
      ...headers,
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      textPart,
      `--${boundary}`,
      `Content-Type: ${m.attachment.contentType}; name="${name}"`,
      `Content-Disposition: attachment; filename="${name}"`,
      "Content-Transfer-Encoding: base64",
      "",
      b64Lines(m.attachment.data),
      `--${boundary}--`,
    ].join(CRLF) + CRLF
  );
}

/** base64url without padding, as the Gmail API `raw` field expects. */
export function toBase64Url(s: string): string {
  return Buffer.from(s, "utf8").toString("base64url");
}

/** A Message-ID tied to our message row, so a retry produces the same header. */
export function messageIdFor(rowId: string, fromEmail: string): string {
  const domain = fromEmail.split("@")[1]?.replace(/[^a-z0-9.-]/gi, "") || "mail.local";
  return `<px.${rowId}@${domain}>`;
}
