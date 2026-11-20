// Ready-made critics for the draft kinds (assignment, email, LinkedIn messages). They build the evidence, the rendering and the code checks from the
// agent's own input, so every caller (workflow, evals, live run) gives the critic the same, complete context.
import type { AgentContext, AgentResult, CriticVerdict } from "./framework";
import { assignmentWriterFor, orderClaims, templateGuidance, type A8Input } from "./a8-assignment-writer";
import { checkOutreach, finaliseEmails, type A12Input, type A12Output } from "./a12-outreach-writer";
import { criticFor } from "./a13-critic";
import { checkLinkedIn, finaliseLinkedIn, type A18Input, type A18Output } from "./a18-linkedin-writer";

type Critic = (draft: unknown) => Promise<CriticVerdict & { costUsd: number }>;

/** The critic sees the assignment as built for the engine's layout (D113); the kb_brief note is shown after it. */
/** What the assignment critic checks the draft against: the same claims, order and evidence labels the writer saw. */
export function assignmentEvidence(input: A8Input) {
  return {
    company: input.company_name, problem: input.problem.statement, matching_win: input.matching_win.text,
    claims: orderClaims(input).map((c) => ({ ...c, ...(input.research?.claim_labels[c.id] ? { evidence: input.research.claim_labels[c.id] } : {}) })),
    template_id: input.template_id, template_guidance: templateGuidance(input.template) || null, // D185
  };
}

export function assignmentCritic(actx: AgentContext, input: A8Input, sink?: AgentResult<unknown>[]): Critic {
  const w = assignmentWriterFor(actx.engine);
  return criticFor(
    actx,
    "assignment",
    assignmentEvidence(input),
    (d) => {
      const body = w.build(input, d);
      return body.note ? `${body.markdown}\n\n--- note sent with the brief ---\n${body.note}` : body.markdown;
    },
    (d) => w.check(input, d),
    sink,
  );
}

/** The critic sees the email as it will be sent: brief link and signature included. */
export function renderEmailForCritic(o: A12Output, senderName: string, briefUrl?: string | null): string {
  const m = finaliseEmails(o, senderName, briefUrl);
  return `Subject: ${m.subject}\n\n${m.initial}\n\n--- follow-up 1 ---\n${m.follow_up_1}\n\n--- follow-up 2 ---\n${m.follow_up_2}`;
}

export function emailCritic(actx: AgentContext, input: A12Input, sink?: AgentResult<unknown>[]): Critic {
  return criticFor(
    actx,
    "email",
    { company: input.company_name, problem: input.problem, claims: input.claims, matching_win: input.matching_win, assignment_title: input.assignment_title },
    (d) => renderEmailForCritic(d as A12Output, input.sender_name, input.brief_url),
    (d) => checkOutreach(input, d as A12Output, actx.engine),
    sink,
  );
}

/** The critic sees the LinkedIn messages as the user will send them: the brief link included after the message (D211). */
export function renderLinkedInForCritic(o: A18Output, briefUrl?: string | null): string {
  const m = finaliseLinkedIn(o, briefUrl);
  return `--- connection note ---\n${m.connection_note}\n\n--- message after they accept ---\n${m.message}\n\n--- follow-up ---\n${m.follow_up}`;
}

export function linkedinCritic(actx: AgentContext, input: A18Input, sink?: AgentResult<unknown>[]): Critic {
  return criticFor(
    actx,
    "linkedin",
    { company: input.company_name, problem: input.problem, claims: input.claims, matching_win: input.matching_win, assignment_title: input.assignment_title, recipient: input.contact },
    (d) => renderLinkedInForCritic(d as A18Output, input.brief_url),
    (d) => checkLinkedIn(input, d as A18Output, actx.engine),
    sink,
  );
}
