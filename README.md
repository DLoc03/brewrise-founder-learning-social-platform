# Brewrise

Brewrise is an LMS and social platform where aspiring founders learn, build evidence-backed projects, connect with mentors and investors, and earn trust through stage gates.

The platform combines two equal pillars:

- **Learning** creates a structured journey: learning paths, cohorts, assignments, projects, stage gates, and evidence of capability.
- **Social** creates identity, discovery, connection, and reputation: profiles, journeys, badges, organizations, mentors, and investors.

Learning evidence flows into the social profile. Social connections lead learners to mentors, instructors, organizations, and investors.

## Current slice

Slice 1 proves one complete loop: one learner in an anchor organization completes a learning path, builds a project, receives mentor feedback, reaches the Founder-ready gate, pitches to a verified investor, and records an investment commitment. Brewrise does not hold money.

See [docs/SLICE_1.md](docs/SLICE_1.md) for scope and acceptance criteria.

## Product principles

- Milestones are stage gates with conditions, evidence, and unlocks.
- Roles are fluid: one person may be a learner, mentor, instructor, investor, and organization member in different contexts.
- The platform is multi-tenant-ready and starts with one anchor organization.
- Investor progression is based on portfolio reputation, not investment amount.
- Money may buy presence and tools, never achievements, certificates, milestones, or trust.
- Evidence carries one of four provenance labels: self-declared, document-checked, confirmed by a related party, or recorded by the system.
- Brewbase may be introduced inside Brewrise, but it is never mandatory.
- One person may hold many projects; ownership belongs to the founding team, and each project carries its own visibility, journey, and gates.

## Stack

- Backend: PHP 8.3, Laravel 12, MySQL 8, Sanctum, OpenAPI via Scramble.
- Frontend: Next.js App Router, TypeScript strict, Tailwind CSS, TanStack Query, React Hook Form, Zod.
- Internationalization: English by default and Vietnamese, using next-intl on the frontend and Laravel localization on the backend.
- Repository: monorepo with `apps/api`, `apps/web`, `packages/contracts`, and `tests/e2e`.
- Quality: Pest, Vitest, and Playwright.

Laravel remains the business core. Realtime capabilities are added gradually around that core when a real feature requires them.

## Status

Slice 1 foundation (BR-001 to BR-009 with UI and performance batches) is implemented; BR-010 total acceptance is in review. See [docs/SLICE_1_ACCEPTANCE.md](docs/SLICE_1_ACCEPTANCE.md) for the per-role acceptance walkthrough.

## Local development

Docker Compose runs MySQL, the Laravel API, and the Next.js web app:

```bash
docker compose up --build
```

Local ports (chosen to avoid collisions with other local stacks):

- Web: http://localhost:3003/en and http://localhost:3003/vi
- Admin workspace: http://localhost:3004/vi
- API health: http://127.0.0.1:8003/api/health
- API documentation: http://127.0.0.1:8003/docs/api
- MySQL: `127.0.0.1:3313` (database `brewrise`, user `brewrise`), bound to localhost only for database tools.

Container ports stay standard (web 3000, API 8000, MySQL 3306); only host mappings differ. The web image bakes the internal API address `http://api:8000` at build time, so after changing API addressing the web image must be rebuilt. First-clone boot is one command and self-healing: Compose gates the API on an authenticated MySQL healthcheck, the API entrypoint waits for the database with bounded logged retries, migrations are idempotent (every table, column, and index creation is guarded, so a boot interrupted mid-migration re-runs to completion instead of failing with "table already exists"), migration and seed steps retry a bounded number of times and then fail loudly, and sample data seeds into an empty or partially seeded database while a fully seeded database is left untouched so restarts never reset acceptance data. The API container restarts on failure at most five times, so a genuine defect surfaces in `docker compose logs api` instead of crash-looping. Recovery from a corrupted local volume is a last resort only: `docker compose down -v` deletes local database and storage volumes, then `docker compose up -d --build` boots from scratch. If the API container is not running, check `docker compose ps` and `docker compose logs --tail=80 api` before running artisan commands inside it. Rebuild one service with `docker compose up -d --build web` or `docker compose up -d --build api`. Container logs: `docker compose logs --tail=80 api` (or `web`, `mysql`).

Without Docker, the API and web app run separately:

```bash
cd apps/api && composer install && cp .env.example .env && php artisan key:generate && php artisan serve
npm install && npm run dev:web
```

Checks:

```bash
npm run check:i18n
npm run typecheck
npm test
npm run build:web
cd apps/api && ./vendor/bin/pest
```

## Sample accounts

Seed data creates sample accounts for acceptance checks. Every sample account uses the password `password`.

| Account | Email |
| --- | --- |
| Platform Admin | platform@brewrise.test |
| Organization Admin | org-admin@brewrise.test |
| Instructor | instructor@brewrise.test |
| Learner | learner@brewrise.test |
| Mentor | mentor@brewrise.test |
| Investor | investor@brewrise.test |
| Second Organization Admin | org2-admin@brewrise.test |
| Second Learner | learner2@brewrise.test |
| Founder-ready sample founder | founder-ready@brewrise.test |
| Second Investor | investor2@brewrise.test |
| Mentor Applicant (pending approval) | mentor-applicant@brewrise.test |
| Investor Applicant (pending approval) | investor-applicant@brewrise.test |
| Pending Organization Admin | harbor-admin@brewrise.test |

Administration lives in the separate workspace at http://localhost:3004/vi (own domain in deployment): sign in as the platform sample account to work the approval queue (pending mentor, investor, and organization requests), platform rules, and the audit log; sign in as an organization admin to manage only that tenant. Every decision asks for a reason. Run `php artisan migrate --seed` inside `apps/api` after configuring the database connection. Under Docker Compose the entrypoint migrates and seeds automatically; the learner sample account lands on the Learning hub with one in-progress course.

## Development workflow

- Each task gets its own new branch, waits for acceptance, and merges through a pull request only after acceptance passes (one task, one branch). Direct pushes to the main branch are not used for feature work.
- Long-term conventions live in repository documentation: product and architecture decisions in [DECISIONS.md](DECISIONS.md), interface rules in [docs/UI_GUIDELINES.md](docs/UI_GUIDELINES.md), scope in [docs/SLICE_1.md](docs/SLICE_1.md), and task state in [TASK.md](TASK.md). Changes to ports, build steps, seed data, or acceptance accounts update the run documentation in the same change.
- Repository documentation uses neutral wording only: no personal names, pronouns, or machine-specific details.
