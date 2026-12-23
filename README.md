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

## Stack

- Backend: PHP 8.3, Laravel 12, MySQL 8, Sanctum, OpenAPI via Scramble.
- Frontend: Next.js App Router, TypeScript strict, Tailwind CSS, TanStack Query, React Hook Form, Zod.
- Internationalization: English by default and Vietnamese, using next-intl on the frontend and Laravel localization on the backend.
- Repository: monorepo with `apps/api`, `apps/web`, `packages/contracts`, and `tests/e2e`.
- Quality: Pest, Vitest, and Playwright.

Laravel remains the business core. Realtime capabilities are added gradually around that core when a real feature requires them.

## Status

Repository foundation, data model, and monorepo scaffolding are in place. Slice 1 business features have not started yet.

## Local development

Docker Compose runs MySQL, the Laravel API, and the Next.js web app:

```bash
docker compose up --build
```

- Web: http://localhost:3003/en and http://localhost:3003/vi
- API health: http://localhost:8000/api/health
- API documentation: http://localhost:8000/docs/api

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

Run `php artisan migrate --seed` inside `apps/api` after configuring the database connection.
