# Tasks

## Done

- BR-001 — Repository foundation: product scope, decisions, stack, layout architecture, and UI guidelines.
- BR-002 — Data model and domain contracts for identity, organizations, learning, projects, trust, connections, and audit.
- BR-003 — Monorepo scaffolding: Laravel API, Next.js web, shared contracts, Docker Compose, and CI.
- BR-004 — Authentication, role capabilities, organization scoping, and tenant-isolation tests.
- BR-005 — Slice 1 learning path, cohort, assignments, and learner progress.
- BR-006 — Project evidence, mentor feedback, and Founder-ready gate.

## In review

- Brewrise Space layout — Public / Private / Protected layout layers; Protected role spaces (/me/{role}) use one grouped, collapsible sidebar (teaching sections merged in, `?section=` deep links, compact return-to-platform footer, thin rounded scrollbar), no shared platform header, no second inner sidebar, no repeated space/role/organization naming; role/organization switcher is standalone (centered chooser card, no sidebar/header); Không gian Brewrise common dashboard (/me) fully separate from role spaces in layout, menu, and navigation (light top bar, overview of path progress and roles/organizations held); organization scope comes from the switcher acting context, shown once, never re-chosen in-space.
- A1 — Assignment management and instructor workspace: draft/published/archived assignments, two-layer deadlines, late policy, attempt limits with revision grants, submitted/not-submitted lists, organization-admin view-only, Teaching space (Overview, My courses, Assignments, Grading queue, Learners) inside the separate Brewrise Space workspace layout, learner Path/Learners/Discuss taskbar with bookmark quick jump. File/URL submission, scores/rubric, quiz, rich editor, and notifications remain later slices (A2/A3/A4).

- BR-009 — Platform and organization administration with audit log: administration zone at `/admin` with its own sidebar layout; platform administration (explicit platform context) approves or rejects pending Mentor, Investor, and organization requests, defines platform rules, and moderates accounts, every decision requiring a reason recorded in the audit log with the acting context; organization administration covers only the administered tenant (member management with reasons, tenant-scoped audit entries) and cannot grant global Mentor/Investor roles, edit badges, define platform rules, or see other tenants, enforced server-side. Sample data seeds pending mentor/investor/organization requests and standing platform rules without reverting decisions on re-seed.

- BR-UI-005 — Profile and role-switching clarity: owner edit action sits under the profile headline; achievements use pill tabs (Brewrise achievements / personal achievements) with provenance labels only inside badge details and no crude system wording in user-facing copy; a role across several organizations shows an organization count in the avatar dropdown and opens a dedicated organization picker page (`/me/switch/{role}`) instead of stacked nested expansion, with a dedicated role picker page (`/me/switch`) for mobile; the reputation explainer card is replaced by a dismissible Brewbase banner in the social zone and the reputation law moves to terms/platform rules (`/terms`); role avatars drop corner glyphs, reserving the corner for a future user-chosen earned-badge mini and avatar frame; the management page carries no direct role-switching controls.
- BR-UI-005 acceptance fix: server-side profile fetch forwards the page origin so the session cookie is recognized and owner edit controls render reliably (with a client-side owner check as safety net); guests receive a limited profile preview (name, headline, avatar role) plus a sign-in prompt, with full sections enforced in the API payload; profile role display is header chips for active roles only, detailed verification/contribution status stays in personal management.

- BR-PERF-004 — Bulletproof first-clone boot: every migration is idempotent (guarded table/column/index creation, including the framework tables), so a boot interrupted after creating tables but before the migrations ledger was written re-runs to completion instead of looping on "table already exists"; entrypoint retries migrations (5) and seeding (3) with clear logs and non-zero exit, seeds empty or partially seeded databases via sentinel checks, and the API container restarts on failure at most five times instead of crash-looping. Covered by MigrationIdempotencyTest (ledger-missing re-run, first-migration ledger-missing re-run, seed-twice without duplicates).

- BR-PERF-003 — Docker first-boot race: MySQL healthcheck now runs an authenticated query against the application database (a bare ping passed during first-boot initialization), the API entrypoint waits with bounded logged retries for the database before migrating, and services restart unless stopped, so a fresh clone no longer exits the API container with Connection refused.

- BR-008 — Public social profile, badges, trust labels, and journey: LinkedIn-like public profile at `/profile/{id}` distinct from the personal management page at `/me`; only the profile owner can edit profile content or add external credentials (enforced server-side); profile visibility public/members/private; badges awarded from recorded evidence (path completion, Founder-ready, funded, mentor feedback) with evidence provenance and the four trust labels; external credentials stay self-declared; journey timeline from evidence and badge awards. Static interface text paints on the first frame; skeletons reserve only data regions.

- BR-UI-004 — Mobile overflow and avatar flicker: header fits 320/375px (wordmark hides on small phones, guest language switcher moves to the mobile menu sheet, compact non-wrapping login button, mega menu and account dropdown as inset sheets, no horizontal scroll on learning/projects/dashboard pages); last-known user snapshot (name + acting context) in localStorage and a cookie renders the identical role avatar on first paint with background revalidation, fixed account slot, guests see login immediately; role-switch stability via dashboard skeleton with reserved dimensions, cached dashboard payload across switches, preserved scroll position, reserved stat-card height, and toast messages. Skeleton extension: per-route shells for /me, /me/[role], /learning, /learning/my, /learning/explore, /learning/[enrollmentId], /learning/path/[id], /projects from shared primitives, ~200ms delayed visibility, stale-while-revalidate page cache for Back/role-switch/refetch, route loading files.

- BR-PERF-002 — Header session-state robustness: current-user client never caches guest/error results, seeds cache from login/register response, retries once on transient failure, and shows an avatar placeholder (click to retry) instead of the login button while a session hint is present but the request is pending or failing. API container persists its generated APP_KEY in a storage volume so rebuilds/restarts no longer invalidate existing session cookies.

- BR-PERF-001 — Request performance and mobile app bar: API server runs multiple workers with OPcache and cached config/routes so concurrent requests no longer serialize behind one PHP worker; column-limited auth payload; batched investor discovery/connection queries (no N+1); performance indexes; client current-user dedupe, short cache, and request timeouts so the header never hangs blank; mobile bottom app bar (Brewrise, Learning, Projects, Manage, Menu sheet) with safe-area padding, compact mobile header, and touch targets.

- BR-007 — Investor connection and two-sided investment commitment confirmation: verified-investor discovery of Founder-ready projects, connection requests with founder accept/decline, commitment terms proposed by either side, separate two-sided confirmation, status history, audit log, in-app notifications, investor portfolio from confirmed commitments, and seeded pending/partially-confirmed/confirmed examples.

- BR-UI-003 — Role avatars redesigned in the chosen flat faceless bust style: solid vibrant background per role, geometric shapes, two-tone shading, soft base shadow, per-role clothing and accent (graduation cap, glasses, board, coin/chart, keycard, shield), readable at 32px.

- BR-UI-002 — Hotfix: header auth state refresh after login/logout/context switch and route change; account-menu hook-order crash on reload fixed; malformed learning/auth payloads degrade gracefully; error boundaries for the locale and learning routes.

- BR-UI-001 — (round 3: dismissible dropdowns, shadcn-style selects, link-button Explore actions, localized gate text, nested organization scope in role switching, diverse Learning hub sections, curated Explore collections with filter counts, hybrid enrollment with path detail page and paid-course-ready slots, delivery report/checklist convention) — Learning hub with Continue learning, joined-course preview, and explore highlights; separate My courses and Explore pages with search/filter/sort; per-enrollment course workspace; input placeholders, password eye toggle, slim header bar with wide grouped mega menu, interface icons, localized role switching with pre-designed role avatars, per-role personal dashboards under `/me/{role}`, EN/VI language switcher in the avatar dropdown; run documentation and workflow conventions recorded.

## In review
- BR-009 — Separate administration workspace (`apps/admin`, port 3004): approvals with reasons, platform rules, moderation, audit log, organization-admin tenant scope; main platform carries no administration route.

## In review
- BR-010 acceptance fix batch — validation/toast system, sequential lesson workspace, global grading queue with revision flow, mobile menu de-duplication (assignment CRUD, scores/rubric, deadlines, file submission, grouped notifications deferred to deep LMS phase).
- BR-010 acceptance fix (learning workspace and feedback copy): submitted assignments gate resubmission behind an explicit Resubmit button (input, submit, cancel; approved assignments cannot resubmit); completed lessons offer a next-lesson/next-assignment button to the next unlocked curriculum item, with a completion card at the end; assignment states (waiting for grading, passed, revision requested) are colour- and label-distinct in the sidebar, submission header, and status cards, with the waiting-for-grading message shown only while pending; instructor feedback is a prominent tinted card per state; validation messages are field-specific in EN/VI across web and admin (no generic required/invalid/min-length copy, API 422s mapped to the same specific copy); every toast carries an action-specific title and message on the white toast card, with warning tone for validation blocks.
- BR-010 — Slice 1 total acceptance: automated full-loop test (learner to confirmed commitment, badges/journey/profile, audit, tenant isolation), organization-picker flash fix, total acceptance checklist in docs/SLICE_1_ACCEPTANCE.md. Slice 1 foundation complete pending acceptance.

## Deferred

- Detailed Mentor and Investor verification.
- AI-assisted verification interviews.
- Paid organization packages, payments, and visibility boosts.
- Full social feed, groups, and realtime messaging.
- Tenant self-registration.
- Live Brewbase data integration.
- Account settings page for every account.
- Onboarding survey for new members (discovery source, student/working status, current role, learning goal) feeding path recommendations, after the MVP slice.
- Avatar badge showcase: a user-chosen earned badge shown as a mini on the avatar corner with a tasteful avatar frame, earned badges only.
