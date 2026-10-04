# DECISIONS

Format: ID | date | decision | reason | alternative | status. New decisions append below. Changing a decision adds a new row that supersedes the old one; never delete rows.

| ID | Date | Decision | Reason | Alternative | Status |
|---|---|---|---|---|---|
| D1 | 2026-10-04 | Launch functions: Product first, BD second; Sales, Marketing, Project Management, HR waitlisted | Founder can write and QA v1 playbooks from first-hand experience; each engine needs its own eval set | All 6 at launch | Approved, revisable |
| D2 | 2026-10-04 | Orchestration: Trigger.dev v4 durable tasks; LangGraph deferred | Waitpoint tokens map onto the 5 gates; production-grade LangGraph takes months | Inngest; LangGraph | Approved, revisable |
| D3 | 2026-10-04 | Outreach email: Gmail API with `gmail.send` only; Google verification submitted in Phase 0 | Sensitive scope, no security assessment; `gmail.readonly` is restricted | Read + send with security assessment | Approved |
| D4 | 2026-10-04 | Codebase: new multi-tenant repo; Gods-i used as read-only reference; proven modules ported | Gods-i is single-user and in active personal use; restart clean over patching | Extend Gods-i in place | Approved |
| D5 | 2026-10-04 | Language: TypeScript end to end | One language and one schema source | Python backend variant | **Pending Phase A audit** |
| D6 | 2026-10-04 | Pricing mechanics: $99/month, 15 companies per cycle, cancel anytime | Cap protects margin and enforces targeting | Uncapped | Approved |
| D7 | 2026-10-04 | Product name and domain | Needed for Stripe, legal pages, Google verification | n/a | **Pending founder** (needed before Phase 2; ideally during Phase 0) |
| D8 | 2026-10-04 | Documents: react-pdf + docx rendered in workers | No headless browser to run or scale | HTML to PDF via Chromium | Approved, revisable |
| D9 | 2026-10-04 | UI kit: Tailwind CSS + shadcn/ui | Fast, owned components | Mantine | Approved, revisable |
| D10 | 2026-10-04 | Reply capture: one-tap capture + follow-up pre-confirmation; forwarding inbox in V1.1 | Works with send-only scope | Apply for `gmail.readonly` | Approved |
| D11 | 2026-10-04 | Notification email: Resend | Keeps product email off the user's mailbox | Postmark | Approved, revisable |
| D12 | 2026-10-04 | Concierge-first launch: charge first users before self-serve UI; founder QA on every draft; copy-to-send until Phase 4 | Revenue before polish; Gmail verification not on the critical path for first users | Wait for full self-serve | Approved |
