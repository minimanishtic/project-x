// Word-level diff for edit tracking (SPEC 18: assignment, CV and email edits saved as diffs).
export type DiffOp = { op: "=" | "-" | "+"; text: string };

export function wordDiff(before: string, after: string): DiffOp[] {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  // LCS table; drafts are short (under a few thousand tokens), so O(n*m) is fine.
  const n = a.length, m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: DiffOp[] = [];
  const push = (op: DiffOp["op"], text: string) => {
    const last = out.at(-1);
    if (last && last.op === op) last.text += text;
    else out.push({ op, text });
  };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { push("=", a[i]!); i++; j++; }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) { push("-", a[i]!); i++; }
    else { push("+", b[j]!); j++; }
  }
  while (i < n) push("-", a[i++]!);
  while (j < m) push("+", b[j++]!);
  return out;
}

export function changedWords(ops: DiffOp[]): number {
  return ops.filter((o) => o.op !== "=").reduce((s, o) => s + o.text.split(/\s+/).filter(Boolean).length, 0);
}
