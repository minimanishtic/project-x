import { z } from "zod";

// Gate decisions (SPEC 4.1, 12.3). Gates 1 and 2 belong to the campaign; 3 to 5 to one user_company (D16).
export const GateKind = z.enum(["g1", "g2", "g3", "g4", "g5"]);
export type GateKind = z.infer<typeof GateKind>;
export const COMPANY_GATES: readonly GateKind[] = ["g3", "g4", "g5"];

export const RejectionReason = z.enum([
  "wrong_stage",
  "wrong_industry",
  "wrong_location",
  "too_big",
  "too_small",
  "not_interested",
  "already_applied",
  "other",
]);

export const G1Decision = z.object({
  kind: z.literal("g1"),
  approved: z.literal(true),
});

export const G2Decision = z.object({
  kind: z.literal("g2"),
  companies: z
    .array(
      z.object({
        userCompanyId: z.uuid(),
        approve: z.boolean(),
        reason: RejectionReason.optional(),
        note: z.string().max(500).optional(),
      }),
    )
    .min(1),
});

export const G3Decision = z.object({
  kind: z.literal("g3"),
  problemStatementId: z.uuid(),
  assignmentVersion: z.number().int().positive(),
  approve: z.boolean(),
});

export const G4Decision = z.object({
  kind: z.literal("g4"),
  roleIds: z.array(z.uuid()),
  cvApproved: z.boolean(),
});

export const G5Decision = z.object({
  kind: z.literal("g5"),
  messages: z
    .array(
      z.object({
        messageId: z.uuid(),
        action: z.enum(["approve", "skip"]),
      }),
    )
    .min(1),
});

export const GateDecision = z.discriminatedUnion("kind", [G1Decision, G2Decision, G3Decision, G4Decision, G5Decision]);
export type GateDecision = z.infer<typeof GateDecision>;
