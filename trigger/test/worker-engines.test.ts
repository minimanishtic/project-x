import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// A deployed worker has no engines/ folder (D148, D178): worker code loads the bundled engine. The only disk read
// allowed is the local branch in workflow.ts, where APP_ENV=local lets engine edits show up without a rebundle.
describe("worker engine loading", () => {
  it("never reads engines/ from disk outside the APP_ENV=local branch", () => {
    const src = join(__dirname, "../src");
    const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
    const offenders = files.flatMap((f) =>
      readFileSync(join(src, f), "utf8")
        .split("\n")
        .map((line, i) => ({ where: `${f}:${i + 1}`, line }))
        .filter(({ line }) => /\bloadEngine\(/.test(line) && !/appEnv === "local" \? loadEngine\(/.test(line)),
    );
    expect(offenders.map((o) => o.where)).toEqual([]);
  });
});
