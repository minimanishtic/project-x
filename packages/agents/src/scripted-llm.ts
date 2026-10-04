// Test and offline LLM clients. Not an LLM call: they return provided outputs, validated against the schema.
import type { z } from "zod";
import { MODEL_TIERS } from "@app/core";
import type { StructuredRequest, StructuredResult } from "@app/integrations/claude";
import type { LlmClient } from "./framework";

export type Responder = (req: StructuredRequest<z.ZodType>) => unknown;

/** Returns scripted outputs per agent id, in order. Records every request for assertions. */
export class ScriptedLlm implements LlmClient {
  readonly requests: StructuredRequest<z.ZodType>[] = [];
  constructor(private readonly script: Record<string, Responder | unknown[]>) {}

  async structured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>> {
    this.requests.push(req as unknown as StructuredRequest<z.ZodType>);
    const entry = this.script[req.agent];
    if (entry === undefined) throw new Error(`ScriptedLlm: no script for ${req.agent}`);
    const raw = Array.isArray(entry) ? entry.shift() : (entry as Responder)(req as unknown as StructuredRequest<z.ZodType>);
    if (raw === undefined) throw new Error(`ScriptedLlm: script for ${req.agent} exhausted`);
    const output = req.schema.parse(raw);
    return {
      output,
      model: `scripted:${MODEL_TIERS[req.tier].id}`,
      tier: req.tier,
      costUsd: 0,
      usage: { input_tokens: 0, output_tokens: 0 } as StructuredResult<unknown>["usage"],
      fellBack: false,
    };
  }
}
