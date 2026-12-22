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

Repository foundation and product decisions are being established. Application scaffolding has not started yet.
