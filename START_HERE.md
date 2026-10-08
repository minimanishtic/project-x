# START HERE (for Manish)

## Decision: new repo, Gods-i as a read-only reference

Build in a **new, separate project folder**. Claude Code clones Gods-i fresh into a sibling folder and reads it from there.

| Option | Verdict | Why |
|---|---|---|
| Build inside the Gods-i repo | No | Gods-i is a single-user tool you are using for your own search. Multi-tenancy (RLS, per-user OAuth, billing, queues) is a structural rewrite, and Claude Code would inherit Gods-i's conventions and history. Your rule: restart clean over patching. |
| New repo, Claude Code reads Gods-i from GitHub file by file | No | Slow, no grep across the codebase, can't run its offline tests. |
| **New repo + fresh local clone of Gods-i in a sibling folder** | **Yes** | Full search and test access, your working Gods-i copy is never touched, and a fresh clone excludes your local `.env` files. |

## Folder layout
```
~/Projects/
  _reference/            <- empty at start; Claude Code clones Gods-i here in Phase A
  project-x/             <- this kit goes here
    CLAUDE.md
    .env.example
    .claude/settings.json
    docs/SPEC.md
    docs/BUILD_PLAN.md
    docs/DECISIONS.md
    docs/SETUP_CHECKLIST.md
```
`START_HERE.md` and `KICKOFF_PROMPT.md` are for you. They can stay out of the repo.

## Steps
1. Push the latest Gods-i code to GitHub (no secrets committed).
2. (Since 2026-10-08, D106: the repo lives in `~/Project X`; the reference clone stays in `~/Projects/_reference`.) `mkdir -p ~/Projects/_reference ~/Projects/project-x` and copy the kit files into `project-x` with the layout above (keep the hidden `.claude` folder).
3. Open `~/Project X` in Cursor.
4. In Cursor's terminal: `claude --add-dir ~/Projects/_reference`
   (`--add-dir` gives Claude Code file access to a folder outside the working directory: code.claude.com/docs/en/permissions, "Working directories".)
5. Paste the prompt from `KICKOFF_PROMPT.md` with the Gods-i GitHub URL filled in.
6. While Phase A runs, work through `docs/SETUP_CHECKLIST.md` (accounts and keys for Phase 0 and 1).

## What the kit does

| File | Role |
|---|---|
| `CLAUDE.md` | Always-on guardrails. Claude Code loads CLAUDE.md from the working directory at launch (code.claude.com/docs/en/memory). |
| `docs/SPEC.md` | What to build: flows, schema, agents, engines, integrations, security, caps. |
| `docs/BUILD_PLAN.md` | Phases A to 5 with tasks, exit checks and a hard STOP after each phase. |
| `docs/DECISIONS.md` | D1 to D12 pre-filled; D5 (language) and D7 (name) pending. |
| `docs/SETUP_CHECKLIST.md` | Your manual steps by phase. |
| `.claude/settings.json` | Auto-accepts file edits; pre-approves routine pnpm/git/Supabase-local commands; asks before `git push`, `supabase db push` and Vercel commands; blocks force-push, `git reset --hard`, and reading or editing `.env` files except `.env.example`. Rule syntax per code.claude.com/docs/en/permissions. |
| `.env.example` | Starter list of every key the build needs. |

## About one-shotting
Inside each phase, Claude Code runs without stopping for routine choices. It stops 7 times: after Phases A, 0, 1, 2, 3, 4 and 5. A single uninterrupted run across all phases would let an early mistake (wrong schema, wrong language, weak engine output) compound through everything built on top of it. Each checkpoint should take you 10 to 15 minutes.

## What to check at each STOP
1. Read the phase report at the bottom of `docs/PROGRESS.md`.
2. Exit checks show real command output, not claims.
3. `docs/QUESTIONS.md`: answer what is open.
4. `docs/DECISIONS.md`: skim new rows for anything you disagree with.
5. Phase 1 only: rate the sample shortlists and assignments yourself. If they aren't good enough to show a paying user, fix the engine content before Phase 2.
6. Merge the PR, then send the follow-up prompt from `KICKOFF_PROMPT.md`.

## When you can charge
End of Phase 2 (concierge). You review every draft through the admin queue; users approve in the browser and send outreach from their own mail. Gmail automation (Phase 4) is not on the path to your first paying users.
