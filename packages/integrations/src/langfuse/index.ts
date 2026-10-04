// Langfuse tracing (SPEC 11.5, 17): one trace per campaign, one generation per agent call.
// Docs (accessed 2026-10-04): https://langfuse.com/docs/observability/sdk/typescript/overview
// Packages: @langfuse/tracing + @langfuse/otel on the OpenTelemetry NodeSDK.
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { startObservation } from "@langfuse/tracing";
import { NodeSDK } from "@opentelemetry/sdk-node";

export interface GenerationRecord {
  name: string;
  model: string;
  input?: unknown;
  output?: unknown;
  usage: Record<string, number>;
  costUsd: number;
  metadata?: Record<string, unknown>;
  error?: string;
}

export interface TraceHandle {
  traceId: string | null;
  /** Record one LLM call under this trace. */
  generation(rec: GenerationRecord): void;
  end(): void;
}

export interface Tracer {
  /** Starts a trace for a campaign (or any unit of work). */
  trace(name: string, metadata?: Record<string, unknown>): TraceHandle;
  shutdown(): Promise<void>;
}

export class NoopTracer implements Tracer {
  trace(): TraceHandle {
    return { traceId: null, generation: () => {}, end: () => {} };
  }
  async shutdown(): Promise<void> {}
}

/** Test tracer: keeps everything in memory. */
export class MemoryTracer implements Tracer {
  readonly traces: { name: string; metadata?: Record<string, unknown>; generations: GenerationRecord[]; ended: boolean }[] = [];
  trace(name: string, metadata?: Record<string, unknown>): TraceHandle {
    const t = { name, metadata, generations: [] as GenerationRecord[], ended: false };
    this.traces.push(t);
    return {
      traceId: `mem-${this.traces.length}`,
      generation: (rec) => void t.generations.push(rec),
      end: () => void (t.ended = true),
    };
  }
  async shutdown(): Promise<void> {}
}

export class LangfuseTracer implements Tracer {
  private readonly sdk: NodeSDK;

  constructor(opts: { publicKey: string; secretKey: string; baseUrl?: string; environment: string }) {
    this.sdk = new NodeSDK({
      spanProcessors: [
        new LangfuseSpanProcessor({
          publicKey: opts.publicKey,
          secretKey: opts.secretKey,
          baseUrl: opts.baseUrl,
          environment: opts.environment,
        }),
      ],
    });
    this.sdk.start();
  }

  trace(name: string, metadata?: Record<string, unknown>): TraceHandle {
    const root = startObservation(name, { metadata });
    return {
      traceId: root.traceId,
      generation: (rec) => {
        const gen = root.startObservation(
          rec.name,
          {
            model: rec.model,
            input: rec.input,
            output: rec.output,
            usageDetails: rec.usage,
            costDetails: { total: rec.costUsd },
            metadata: rec.metadata,
            ...(rec.error ? { level: "ERROR" as const, statusMessage: rec.error } : {}),
          },
          { asType: "generation" },
        );
        gen.end();
      },
      end: () => root.end(),
    };
  }

  async shutdown(): Promise<void> {
    await this.sdk.shutdown();
  }
}

/** Langfuse when keys exist; otherwise a no-op tracer (NEEDS-KEY: LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY). */
export function createTracer(env: {
  LANGFUSE_PUBLIC_KEY?: string;
  LANGFUSE_SECRET_KEY?: string;
  LANGFUSE_BASE_URL?: string;
  APP_ENV: string;
}): Tracer {
  if (!env.LANGFUSE_PUBLIC_KEY || !env.LANGFUSE_SECRET_KEY) return new NoopTracer();
  return new LangfuseTracer({
    publicKey: env.LANGFUSE_PUBLIC_KEY,
    secretKey: env.LANGFUSE_SECRET_KEY,
    baseUrl: env.LANGFUSE_BASE_URL,
    environment: env.APP_ENV,
  });
}
