// Deterministic idempotency keys for every side effect (CLAUDE.md architecture invariants).
// The same inputs always produce the same key, so a retried step can never act twice.

export const idempotencyKey = {
  send: (messageId: string) => `send:${req(messageId, "messageId")}`,
  enrich: (contactId: string, cycleId: string) =>
    `enrich:${req(contactId, "contactId")}:${req(cycleId, "cycleId")}`,
  render: (docId: string, version: number) => `render:${req(docId, "docId")}:${version}`,
  stripe: (eventId: string) => `stripe:${req(eventId, "eventId")}`,
  razorpay: (eventId: string) => `razorpay:${req(eventId, "eventId")}`,
  draftsReady: (gateId: string) => `drafts-ready:${req(gateId, "gateId")}`,
} as const;

function req(value: string, name: string): string {
  if (!value || value.includes(":")) {
    throw new Error(`idempotency key part "${name}" must be non-empty and must not contain ":"`);
  }
  return value;
}
