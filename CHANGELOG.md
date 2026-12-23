# Changelog

## Unreleased

- BR-PERF-003: fixed Docker first-boot race on a fresh clone where the API container exited with MySQL Connection refused during entrypoint migration. The MySQL healthcheck now verifies an authenticated application-database query, the entrypoint retries the database connection with a clear log before migrating, and services use restart unless-stopped.

- BR-008: public social profile at `/profile/{id}` (server-rendered, SEO metadata) separate from the personal management page; owner-only profile editing and external-credential creation enforced by the API, with public/members/private visibility; badges from recorded evidence with trust labels and provenance detail; journey timeline; navigation labels corrected so Profile opens the public profile and My dashboard opens management. Static titles and interface text render on the first frame; skeleton placeholders reserve only data regions.

- BR-UI-004 skeleton extension: per-route skeleton shells matching final geometry for dashboard, learning hub/my/explore/workspace/path detail, and projects, from shared primitives with reserved dimensions; skeletons appear only after ~200ms to avoid flash on fast responses; previous content is kept on Back navigation, role switch, and refetch with background revalidation; route loading files reserve geometry during transitions.
- BR-UI-004: fixed mobile header overflow at 375/320px (wordmark hides on small phones, guest language switcher moved into the mobile menu sheet, compact non-wrapping login button, inset-sheet dropdowns, no horizontal scroll) and eliminated avatar flicker on reload via a last-known user snapshot rendered on first paint with background revalidation in a fixed account slot. Role switching no longer shifts layout: dashboard skeleton with reserved dimensions, cached payload across switches, preserved scroll, toast messages.

- BR-PERF-002: fixed header showing the login button while a session cookie existed after a rebuild. The API entrypoint generated a new APP_KEY on every container start, invalidating existing session cookies (401 from /auth/me); the key now persists in a storage volume. The web client no longer caches guest/error current-user results, seeds its cache from the login response, retries once on transient failure, and shows a retryable avatar placeholder instead of the login button when a session hint is present.

- BR-PERF-001: fixed slow serialized API responses (single PHP built-in-server worker) with multiple workers, OPcache, and cached config/routes in the API container; trimmed the auth payload, removed N+1 queries from investor discovery and connection lists, added performance indexes, and made the web client dedupe/cache/timeout current-user requests. Added a mobile bottom app bar with safe-area padding, compact mobile header, and larger touch targets.

- BR-007: verified investors discover Founder-ready public projects and request connections; founding teams accept or decline; either side proposes commitment terms (amount, currency, type, note) and both sides confirm separately before a commitment is recorded as confirmed and the project stage becomes funded. Status history, audit log entries, and in-app notifications cover every transition. Brewrise records commitments and holds no money; amount never affects reputation or gates. Investor dashboard portfolio and project pipeline read real commitment data. Sample data adds a pending request, a partially confirmed commitment, and a confirmed funded example.

- BR-UI-003: role avatars redesigned in the flat faceless bust style with a solid vibrant background per role, per-role clothing/hair, and a small role badge accent; avatar convention updated in UI guidelines.

- BR-UI-002 also adds localized EN/VI metadata (title, description, OpenGraph) for every main route, the Br favicon/app icon, and a richer pre-designed role-avatar set with distinct scenes and props per role.
- BR-UI-002 hotfix: header now refreshes authentication state after login, logout, context switch, and navigation instead of showing a stale login button; fixed a hook-order crash that white-screened pages after login and reload; auth and learning payloads are shape-normalized; locale and learning error boundaries added; one-task-one-branch acceptance workflow recorded.

- BR-UI-001 round 3: dropdowns close on outside click and Escape; shadcn-style select and confirm-dialog primitives replace raw HTML selects; Explore actions become underlined link-buttons and buttons use pointer cursors; gate and enum text is localized everywhere; avatar role switching lists main roles once with organization scope nested as a picker; Learning hub gains diverse sections (open-cohort paths, free starters, founder-stage cards, organization tiles, evidence proof band with live counts, honest story/quiz teasers); Explore leads with curated collections then a catalogue with per-option counts, active-filter count, and clear-all; path detail page with sticky call to action, stat strip, expandable curriculum, instructors, evidence, honest reviews, and FAQ; hybrid enrollment with quick-enroll confirmation and paid-course-ready price/purchased slots; delivery overview report and acceptance checklist convention recorded.

- Added BR-UI-001: Learning hub (Continue learning, joined-course preview, explore highlights) with separate My courses and Explore pages carrying search/filter/sort, course workspace on a per-enrollment page, clear placeholders on every input, password show/hide eye toggle, slim header bar with a wide grouped mega menu, consistent interface icons, localized role switching with pre-designed role avatars, per-role personal dashboards, EN/VI language switcher in the avatar dropdown, and recorded branch/pull-request workflow plus local run documentation.

- Added the BR-006 project flow: founding-team projects, relationship-based project lists, project evidence with trust labels, mentor feedback, automatic five-condition Founder-ready gate evaluation with history, and the wide evidence layout for Projects & Pitch.

- Added the BR-005 learning flow: organization-scoped learning paths, modules, lessons, assignments, cohorts, enrollments, lesson progress, versioned submissions, instructor reviews, foundation evidence records, and the two-column learning workspace.
- Added the BR-004 session-cookie authentication, role profiles, organization memberships, acting-context validation, tenant-isolation checks, and sample accounts.

- Added the BR-003 monorepo scaffold: Laravel API with health endpoint, Next.js web with EN/VI i18n and brand tokens, shared contracts, Docker Compose, and CI checks.

- Added the BR-002 data model and domain contracts.
- Established the repository foundation with product scope, decisions, stack, layout architecture, and UI guidelines.
