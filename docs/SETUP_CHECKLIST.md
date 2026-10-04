# SETUP CHECKLIST (Manish's manual steps)

Claude Code cannot create accounts, accept terms, or handle billing. Do these in parallel while it works. Put keys in `.env.local` (never committed) and in Vercel / Trigger.dev environment settings.

## Before Phase A (10 minutes)
- [ ] Push the latest Gods-i code to GitHub. Check that no `.env` or key files are committed.
- [ ] `gh auth login` on the machine running Claude Code, with access to the Gods-i repo.
- [ ] Create the folder layout described in START_HERE.md.

## During Phase A (gather for Phase 0)
- [ ] GitHub: create an empty private repo for the new product; add it as `origin`.
- [ ] Docker Desktop running (Supabase local stack needs it); Supabase CLI installed.
- [ ] Supabase: create a **staging** project. Note URL, publishable key, secret key, DB connection string. Production project comes later.
- [ ] Trigger.dev: create a project; note project ref and dev/staging secret keys.
- [ ] Stripe (test mode): create the product and a $99/month recurring price; note the price ID and test keys. Install Stripe CLI for local webhooks.
- [ ] Sentry: create a project (Next.js); note the DSN.
- [ ] Langfuse: create a project; note public key, secret key, host.
- [ ] Anthropic Console: a dedicated API key for staging, with a monthly spend limit set in the Console (moved from "Before Phase 1"; task 0.8 is tested live). Set `DEV_MAX_LLM_USD` to the total build budget.
- [ ] Node 24 LTS (`nvm install 24`). Installed 2026-10-04 by Claude Code (v24.21.0).
- [ ] Optional: n8n workflow with a Webhook trigger that posts to a Slack channel; note the webhook URL.

## Before Phase 1
- [ ] Apify: API token (existing account and credits).
- [ ] Apollo: a plan that includes API access; generate an API key. **Confirm in Apollo's terms (or with Apollo support) that you may use enriched contact data to send outreach on behalf of your own customers.** This is unverified and is a business risk if the answer is no.
- [ ] Your current CV (PDF or DOCX) for the first headless run.
- [ ] Start answering `engines/product/INTERVIEW.md` once Claude Code creates it (your own playbook as a senior product/growth operator).

## End of Phase 0 / before Phase 2
- [ ] Decide product name and domain (D7). Point the domain at Vercel. Until then the working name is "Project X" (one config value) and deploys use localhost and the Vercel staging URL.
- [ ] Final Terms and Privacy copy. Terms must say there is no placement or interview guarantee. Get a legal review before accepting EU/UK users.
- [ ] Google OAuth client for Supabase Auth (Google sign-in, task 2.11). Needs the domain.
- [ ] **Google OAuth verification (D3b: submit once D7 and legal pages are live; approval required before Phase 4 reaches real users; concierge users never connect Gmail):** Google Cloud project, OAuth consent screen (External), app name, logo, homepage, Privacy and Terms URLs on your verified domain, scope `gmail.send` only, then submit. Until verified, the app is capped at 100 new users for the project's lifetime (support.google.com/cloud/answer/15549945). Check Google's current submission requirements; a scope-usage justification and demo video may be requested (not verified).
- [ ] Resend: account, add and verify your sending domain (DNS records).
- [ ] Stripe: activate live mode (business details), live keys and live price when ready to charge.

## Before Phase 4
- [ ] Google OAuth client (Web) with redirect URIs for staging and production; add yourself and test users as test users while unverified.
- [ ] 2 or 3 test mailboxes for `EMAIL_ALLOWLIST`.

## Before Phase 5
- [ ] Approve a spend cap for live Claude calls during the load test (10 live users).
- [ ] BD engine input (your playbook answers for BD).
