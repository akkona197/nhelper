<div align="center">

# Master Task

**A weekly-calendar task manager with an AI Inbox that turns a pasted chat message into structured, schedulable tasks.**

[![CI](https://github.com/akkona197/nhelper/actions/workflows/ci.yml/badge.svg)](https://github.com/akkona197/nhelper/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflare&logoColor=white)

[Live app](https://master-task.akkona197.workers.dev) · English · [Tiếng Việt](README.vi.md)

![Week view of the calendar](docs/screenshots/calendar-week.png)

</div>

> Repository name: `nhelper`. Product name: **Master Task**. The interface is in Vietnamese. Screenshots use fictional demo data.

## Contents

- [The problem](#the-problem)
- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Engineering practices](#engineering-practices)
- [Security and privacy](#security-and-privacy)
- [Design decisions](#design-decisions)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)
- [How this was built](#how-this-was-built)

## The problem

In a customer service operations team, work arrives as chat messages: a weekly task list from a lead, a request from another team, a reminder in a group thread. One message often mixes several deliverables with labels, owners, links and deadlines written in free form. Copying these into a task tool by hand is slow, and items get lost.

Master Task closes that gap: paste the message, review the tasks the model extracts, add the ones you want to the calendar.

## Features

| Area          | What it does                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Calendar      | Day, 3-day, week and month views. Drag tasks between days, onto projects or labels. Choose which weekdays are shown           |
| Recurrence    | Daily or by weekday, with start and end dates. Each occurrence can be completed, moved or annotated on its own                |
| AI Inbox      | Paste a message or email, get suggested tasks (title, description, priority, estimate, deadline), add the ones you want       |
| Workload      | Estimated hours per week, average per working day (Mon to Sat), completion rate, daily hours chart, CSV export                |
| Reminders     | In-app and browser notifications before a start time or deadline, pushed in real time                                         |
| Notes         | Rich-text notes per task with images (Tiptap), plus a board of draggable sticky notes                                         |
| Home          | Greeting with today's task count and progress, and a rotating encouragement line                                              |
| Feedback loop | Users submit bugs and ideas in the app. A database trigger turns each one into a task on the owner's calendar                 |
| Usage data    | Opt-in product analytics with no user content, a per-user on/off switch and a delete button. See [docs/DATA.md](docs/DATA.md) |
| Mobile        | Collapsing sidebar and layouts checked at 390 px                                                                              |

## Screenshots

|                     Workload                      |                                    Home on a phone                                    |
| :-----------------------------------------------: | :-----------------------------------------------------------------------------------: |
| ![Workload screen](docs/screenshots/workload.png) | <img src="docs/screenshots/home-mobile.png" width="260" alt="Home screen on a phone"> |

## Architecture

```mermaid
flowchart LR
  B["Browser<br/>React 19 + TanStack Start"] --> W["Cloudflare Workers<br/>hosting + SSR"]
  B --> S[("Supabase<br/>Postgres + RLS, Auth,<br/>Storage, Realtime")]
  B --> F["Edge Function<br/>parse-tasks"]
  F --> C["Claude API<br/>structured outputs"]
  G["GitHub Actions"] -->|"CI: types, lint, tests, build,<br/>migrations + RLS tests"| R["Pull requests"]
  G -->|"daily encrypted backup"| S
```

- **Data model.** `tasks` holds the definition, `task_instances` holds one row per occurrence. Recurring tasks are materialized per day, so completing or moving one occurrence never touches the others.
- **One source of truth for scheduling.** "Which tasks belong to this day" is defined once in [`src/lib/scheduling.ts`](src/lib/scheduling.ts) and reused by the calendar, the workload page and the home page.
- **Access control in the database.** Every table in the `public` schema has Row Level Security enabled. A user reads and writes only rows with their own `user_id`.

## Engineering practices

| Practice               | How it is enforced                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Continuous integration | Every pull request runs type checking, ESLint, unit tests and a production build                                                                 |
| Unit tests             | Scheduling rules, error messages and analytics sanitizing are pure functions covered by Vitest                                                   |
| Database tests         | CI applies all migrations to an empty Postgres, then checks that every table has RLS and that one user cannot read or change another user's rows |
| Migrations             | Schema changes are append-only SQL files in [`supabase/migrations`](supabase/migrations)                                                         |
| Graceful degradation   | The UI keeps working when a newer migration has not been applied yet                                                                             |
| Backups                | A daily GitHub Action exports every table page by page, verifies row counts against the server, and stores the result AES-256 encrypted          |
| Contributor guide      | [`CLAUDE.md`](CLAUDE.md) maps the codebase and lists the rules that keep modules from stepping on each other                                     |

## Security and privacy

- **Row Level Security on every table**, verified in CI by [`supabase/tests/rls.test.sql`](supabase/tests/rls.test.sql).
- **User HTML is sanitized** with DOMPurify before rendering ([`src/lib/sanitize.ts`](src/lib/sanitize.ts)).
- **The AI function requires a signed-in user** (`verify_jwt = true`), caps input at 8,000 characters and validates the client timestamp before it reaches the prompt. Provider error details stay in server logs.
- **Feedback is rate limited in the database**: 10 submissions per account per 24 hours, and the sender's email is taken from the session, not from the request body.
- **Secrets never reach the browser.** The client uses the publishable key only. The Anthropic key lives in the Edge Function's secrets.
- **Usage data is opt-in.** A Row Level Security policy rejects any event from a user who has not consented. Events carry no titles, descriptions or notes, and users can delete their own data. Details in [docs/DATA.md](docs/DATA.md).

## Design decisions

**LLM provider and model choice.** The AI Inbox went through several providers in a short period, each change driven by a concrete constraint:

1. Started on the AI service bundled with the original no-code builder.
2. Moved the `parse-tasks` function to Google Gemini to own the integration directly.
3. Added rotation across several Gemini models when individual models hit free-tier limits.
4. Switched to Cloudflare Workers AI after the Gemini free tier became unavailable in the deployment region.
5. Tried Llama 3.1 8B as primary for latency, with 70B as fallback.
6. Settled on Llama 3.3 70B fp8-fast as primary and 8B as fallback, together with a stricter prompt, because task grouping quality mattered more than the latency gain.
7. Moved to the Claude API (Anthropic Messages API) on Claude Haiku 5.5 with structured outputs, so the JSON schema is enforced by the API rather than only by the prompt. The model is set via the `ANTHROPIC_MODEL` env var (default `claude-haiku-5-5`) so it can be changed without a code edit.

**Structured output instead of free-text parsing.** The request passes a JSON schema through `output_config.format`, with every field required and `additionalProperties: false`. The client still treats the response defensively: a deadline the model returns in a bad format becomes "no deadline" instead of an error.

**Grouping rules in the prompt.** The main failure mode was splitting one deliverable into several tasks because it spanned several lines, or turning label lines ("Channel:", "PIC:", week headers) into tasks. The prompt states explicit grouping rules and includes a worked example.

**Local time, not UTC.** The browser sends the user's local time with its UTC offset, and the function tells the model the weekday and the offset. Deadlines are converted to local time as soon as they arrive, so "tomorrow" and "Friday 5 pm" land on the right day for a user in UTC+7.

**Duplicate reminder protection.** Reminders are checked every minute in the browser. With several tabs open or after a reload, the same reminder could be inserted twice. The client checks the database before inserting and de-duplicates on load.

**Consent enforced by the database.** Usage analytics could have been gated in the UI only. Putting the consent check in a Row Level Security policy means a modified client still cannot write events for a user who has not agreed.

**Data ownership and backups.** The app moved from the builder's hosting and database to its own Cloudflare Workers deployment and its own Supabase project. Because this repository is public, the daily export is encrypted before it is stored as a workflow artifact (kept 90 days).

## Getting started

Requires Node.js 22+ and a Supabase project.

```bash
git clone https://github.com/akkona197/nhelper.git
cd nhelper
cp .env.example .env   # fill in your Supabase URL and publishable key
npm install
npm run dev
```

Apply the schema with the Supabase CLI:

```bash
supabase link --project-ref <project-id>
supabase db push
```

Deploy the AI function:

```bash
supabase secrets set ANTHROPIC_API_KEY=<anthropic-api-key>
# optional: override the model (default claude-haiku-5-5)
# supabase secrets set ANTHROPIC_MODEL=<model-id>
supabase functions deploy parse-tasks
```

### Scripts

| Command                | Purpose                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Start the dev server                                                                                                 |
| `npm run build`        | Production build                                                                                                     |
| `npm test`             | Unit tests (Vitest)                                                                                                  |
| `npm run lint`         | ESLint                                                                                                               |
| `npx tsc --noEmit`     | Type check                                                                                                           |
| `./scripts/db-test.sh` | Apply all migrations to a throwaway Postgres and run the RLS and trigger tests ([details](supabase/tests/README.md)) |

### Deployment

Merging to `main` deploys to Cloudflare Workers automatically. Database migrations and the Edge Function are deployed by hand with the two Supabase commands above.

### Backups

The backup workflow needs three repository secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_PASSPHRASE`. Decrypt a backup with:

```bash
gpg -d backup-YYYY-MM-DD.json.gpg > backup.json
```

## Project structure

```
src/
  lib/                    Business rules as pure functions, with unit tests
  routes/                 One file per screen (TanStack Router, file-based)
  components/             Shared components (ui/ is shadcn)
  context/  hooks/        Auth, preferences, reminders, usage consent
  integrations/supabase/  Client and generated types
supabase/
  migrations/             Schema, RLS policies, triggers
  functions/parse-tasks/  Edge Function behind the AI Inbox
  tests/                  RLS and trigger tests run in CI
scripts/                  Database test runner, backup export
docs/                     Usage-data policy and event dictionary
.github/workflows/        CI and daily backup
```

**Tech stack:** TanStack Start, TanStack Router, React 19, TypeScript, Vite 7, Tailwind CSS 4, shadcn/ui, Tiptap, Recharts, Vitest, Supabase (Postgres, Auth, Storage, Realtime, Edge Functions), Cloudflare Workers, Claude API.

## Known limitations

- No evaluation set yet for the AI Inbox. Model choice was made by manual testing, not measured accuracy, latency or cost.
- No password reset flow on the sign-in page.
- The feedback migration hardcodes the owner's email. Change it before reusing the schema.
- Backups cover database tables only, not Storage files.
- Migrations and the Edge Function are deployed manually, not from CI.
- Browser-level end-to-end tests are not part of the repository yet.
- The interface is Vietnamese only.

## How this was built

I own the problem definition, requirements and the design decisions above. The code was written with AI coding assistants (first a no-code builder, then Claude).

## Author

**Phan Nguyen Yen Nhi**, QA Team Lead in customer service operations, building tools for CX teams.
[LinkedIn](https://www.linkedin.com/in/nhiphan197/) · [GitHub](https://github.com/akkona197)
