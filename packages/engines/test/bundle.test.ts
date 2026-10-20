import { describe, expect, it } from "vitest";
import { BUNDLED_ENGINES } from "../src/bundled.generated";
import { bundleEngines, loadBundledEngine, loadEngine } from "../src";

// C2 (D148): deployed workers read engines from the bundle, so it must match engines/ exactly.
describe("bundled engines", () => {
  it("match engines/ on disk (run `pnpm engines:bundle` after editing an engine)", () => {
    expect(BUNDLED_ENGINES).toEqual(bundleEngines());
  });

  it("load to the same config and templates as the disk loader", () => {
    for (const fn of ["pmm", "product", "bd"] as const) {
      const disk = loadEngine(fn), bundled = loadBundledEngine(fn);
      expect(bundled.config).toEqual(disk.config);
      expect(bundled.templates).toEqual(disk.templates);
    }
  });
});
