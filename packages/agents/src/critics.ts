// Ready-made critics for the two draft kinds. They build the evidence, the rendering and the code checks from the
// agent's own input, so every caller (workflow, evals, live run) gives the critic the same, complete context.
import type { AgentContext, AgentResult, CriticVerdict } from "./framework";
import { buildAssignment, checkAssignment, type A8Input, type A8Output } from "./a8-assignment-writer";
import { checkOutreach, finaliseEmails, type A12Input, type A12Output } from "./a12-outreach-writer";
import { criticFor } from "./a13-critic";

type Critic = (draft: unknown) => Promise<CriticVerdict & { costUsd: number }>;

export function assignmentCritic(actx: AgentContext, input: A8Input, sink?: AgentResult<unknown>[]): Critic {
  return criticFor(
    actx,
    "assignment",
    { company: input.company_name, problem: input.problem.statement, claims: input.brief.claims, matching_win: input.matching_win.text },
    (d) => buildAssignment(input, d as A8Output).markdown,
    (d) => checkAssignment(input, d as A8Output),
    sink,
  );
}

/** The critic sees the email as it will be sent: signature and opt-out line included. */
export function renderEmailForCritic(o: A12Output, senderName: string): string {
  const m = finaliseEmails(o, senderName);
  return `Subject: ${m.subject}\n\n${m.initial}\n\n--- follow-up 1 ---\n${m.follow_up_1}\n\n--- follow-up 2 ---\n${m.follow_up_2}`;
}

export function emailCritic(actx: AgentContext, input: A12Input, sink?: AgentResult<unknown>[]): Critic {
  return criticFor(
    actx,
    "email",
    { company: input.company_name, problem: input.problem, claims: input.claims, matching_win: input.matching_win, assignment_title: input.assignment_title },
    (d) => renderEmailForCritic(d as A12Output, input.sender_name),
    (d) => checkOutreach(input, d as A12Output, actx.engine),
    sink,
  );
}
