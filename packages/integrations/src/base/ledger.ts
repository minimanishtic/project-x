// Cost ledger (usage_ledger). Every vendor call writes one entry, including fixture replays (is_fixture = true),
// so budget checks behave the same in tests as in live runs.
export interface LedgerEntry {
  userId: string | null;
  campaignId: string | null;
  step: string;
  vendor: string;
  units: number;
  costUsd: number;
  isFixture: boolean;
}

export interface LedgerWriter {
  write(entry: LedgerEntry): Promise<void>;
}

export class MemoryLedger implements LedgerWriter {
  readonly entries: LedgerEntry[] = [];
  async write(entry: LedgerEntry): Promise<void> {
    this.entries.push(entry);
  }
  total(filter: Partial<Pick<LedgerEntry, "vendor" | "campaignId" | "userId">> = {}): number {
    return this.entries
      .filter((e) => Object.entries(filter).every(([k, v]) => e[k as keyof LedgerEntry] === v))
      .reduce((sum, e) => sum + e.costUsd, 0);
  }
}

/** Fallback writer when no DB is wired (scripts). Logs one line per call without PII. */
export class ConsoleLedger implements LedgerWriter {
  async write(entry: LedgerEntry): Promise<void> {
    console.info(`[ledger] ${entry.vendor} ${entry.step} units=${entry.units} usd=${entry.costUsd.toFixed(6)}${entry.isFixture ? " fixture" : ""}`);
  }
}
