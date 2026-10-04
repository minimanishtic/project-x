// Error classes from SPEC 8: retryable (429, 5xx, timeouts), terminal (validation, revoked token, no credits),
// needs_human (critic fails twice, low-confidence match).
export type ErrorClass = "retryable" | "terminal" | "needs_human";

export class VendorError extends Error {
  constructor(
    message: string,
    public readonly vendor: string,
    public readonly errorClass: ErrorClass,
    public readonly status?: number,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "VendorError";
  }
}

export function classifyHttpStatus(status: number): ErrorClass {
  if (status === 408 || status === 409 || status === 425 || status === 429) return "retryable";
  if (status >= 500) return "retryable";
  return "terminal";
}

/** Network-level failures (DNS, reset, timeout) are retryable. Everything unknown is terminal. */
export function classifyError(err: unknown): ErrorClass {
  if (err instanceof VendorError) return err.errorClass;
  if (err instanceof Error) {
    const code = (err as { code?: string }).code;
    if (err.name === "AbortError" || err.name === "TimeoutError") return "retryable";
    if (code && ["ECONNRESET", "ETIMEDOUT", "ECONNREFUSED", "EAI_AGAIN", "UND_ERR_SOCKET"].includes(code)) {
      return "retryable";
    }
    const status = (err as { status?: number }).status;
    if (typeof status === "number") return classifyHttpStatus(status);
  }
  return "terminal";
}
