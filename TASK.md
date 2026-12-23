# Tasks

## Done

- BR-001 — Repository foundation: product scope, decisions, stack, layout architecture, and UI guidelines.
- BR-002 — Data model and domain contracts for identity, organizations, learning, projects, trust, connections, and audit.
- BR-003 — Monorepo scaffolding: Laravel API, Next.js web, shared contracts, Docker Compose, and CI.
- BR-004 — Authentication, role capabilities, organization scoping, and tenant-isolation tests.
- BR-005 — Slice 1 learning path, cohort, assignments, and learner progress.
- BR-006 — Project evidence, mentor feedback, and Founder-ready gate.

## In review

- BR-PERF-002 — Header session-state robustness: current-user client never caches guest/error results, seeds cache from login/register response, retries once on transient failure, and shows an avatar placeholder (click to retry) instead of the login button while a session hint is present but the request is pending or failing. API container persists its generated APP_KEY in a storage volume so rebuilds/restarts no longer invalidate existing session cookies.

- BR-PERF-001 — Request performance and mobile app bar: API server runs multiple workers with OPcache and cached config/routes so concurrent requests no longer serialize behind one PHP worker; column-limited auth payload; batched investor discovery/connection queries (no N+1); performance indexes; client current-user dedupe, short cache, and request timeouts so the header never hangs blank; mobile bottom app bar (Brewrise, Learning, Projects, Manage, Menu sheet) with safe-area padding, compact mobile header, and touch targets.

- BR-007 — Investor connection and two-sided investment commitment confirmation: verified-investor discovery of Founder-ready projects, connection requests with founder accept/decline, commitment terms proposed by either side, separate two-sided confirmation, status history, audit log, in-app notifications, investor portfolio from confirmed commitments, and seeded pending/partially-confirmed/confirmed examples.

- BR-UI-003 — Role avatars redesigned in the chosen flat faceless bust style: solid vibrant background per role, geometric shapes, two-tone shading, soft base shadow, per-role clothing and accent (graduation cap, glasses, board, coin/chart, keycard, shield), readable at 32px.

- BR-UI-002 — Hotfix: header auth state refresh after login/logout/context switch and route change; account-menu hook-order crash on reload fixed; malformed learning/auth payloads degrade gracefully; error boundaries for the locale and learning routes.

- BR-UI-001 — (round 3: dismissible dropdowns, shadcn-style selects, link-button Explore actions, localized gate text, nested organization scope in role switching, diverse Learning hub sections, curated Explore collections with filter counts, hybrid enrollment with path detail page and paid-course-ready slots, delivery report/checklist convention) — Learning hub with Continue learning, joined-course preview, and explore highlights; separate My courses and Explore pages with search/filter/sort; per-enrollment course workspace; input placeholders, password eye toggle, slim header bar with wide grouped mega menu, interface icons, localized role switching with pre-designed role avatars, per-role personal dashboards under `/me/{role}`, EN/VI language switcher in the avatar dropdown; run documentation and workflow conventions recorded.

## Todo
- BR-008 — Evidence profile, badges, trust labels, and journey timeline.
- BR-009 — Platform and organization administration with audit log.
- BR-010 — Slice 1 acceptance pass across every role.

## Deferred

- Detailed Mentor and Investor verification.
- AI-assisted verification interviews.
- Paid organization packages, payments, and visibility boosts.
- Full social feed, groups, and realtime messaging.
- Tenant self-registration.
- Live Brewbase data integration.
