# Decisions

## DEC-001 — Equal LMS and social pillars

Brewrise is a real social platform combined with a solid LMS. Neither pillar dominates: learning creates structured evidence, while social identity and connections make that evidence discoverable and useful.

## DEC-002 — Stage-gate milestones

Milestones are stage gates. Each gate requires conditions and evidence, and grants a clear unlock. Badges display achievement; they do not replace evidence.

## DEC-003 — Fluid roles

Learner, Mentor, Instructor, Investor, and Organization membership are capabilities, not mutually exclusive account types. One identity may hold several roles in different contexts, each with its own status, verification, milestones, and reputation.

## DEC-004 — Multi-tenant-ready, one anchor organization

The platform starts with one anchor organization to solve cold start, without special code paths for that tenant. Platform administration is separate from organization administration. Identity, profile, badges, and role reputation follow the person across organizations. Tenant data is scoped and fail-closed.

## DEC-005 — Investor reputation

Investor progression is based on portfolio reputation and professional reliability, not the amount invested and not a single project.

## DEC-006 — Trust cannot be bought

Achievements, certificates, badges, milestones, and reputation cannot be purchased. Paid benefits are limited to bounded presence and tools, and eligibility requirements still apply.

## DEC-007 — Evidence provenance

Evidence carries one of four labels: self-declared, document-checked, confirmed by a related party, or recorded by the system. The label describes provenance, not an absolute quality score.

## DEC-008 — Brewbase is optional

Brewbase may be marketed inside Brewrise and linked per project for operations. It is never mandatory. Investor access to operating reports requires founder consent, and shared data is labelled by source.

## DEC-009 — Slice 1 scope

Slice 1 is one cohort, from Learner to investment commitment. Full feed, realtime messaging, free posting, AI interviews, payments, tenant self-registration, complex course authoring, and live Brewbase integration are out of scope.

## DEC-010 — Stack

PHP 8.3, Laravel 12, MySQL 8, Sanctum, and Scramble form the backend. Next.js, TypeScript strict, Tailwind CSS, TanStack Query, React Hook Form, and Zod form the frontend. The repository is a monorepo. Laravel remains the business core; realtime is integrated gradually around it.

## DEC-011 — Internationalization

English is the default locale and Vietnamese is supported from the start. The frontend uses next-intl; the backend uses Laravel localization. APIs return stable codes and enums for the frontend to translate.

## DEC-012 — Zoned layout

The Brewrise showcase page is the entry. Home/feed stays closed until a real feed exists. The social zone uses a LinkedIn-style three-column layout; learning uses a wide two-column workspace; project and pitch use a wide evidence layout; administration keeps its own sidebar.

## DEC-013 — Multiple projects

The project screen is the evidence detail of one project. Above it sits a relationship-based list: my projects, pitching, invited to mentor, and investment portfolio. Ownership belongs to the founding team, and each project has its own visibility, journey, and gates.

## DEC-014 — Data model shape

One global identity holds separate role profiles and organization memberships. Learning progress and project gates remain separate and connect through evidence. Trust labels attach to evidence. Badge awards link back to supporting evidence, reviews require real interactions, journey events are system-generated, and reputation derives per role from recorded activity rather than one global score.

## DEC-015 — Session-cookie authentication

Web authentication uses an httpOnly session cookie through the Next.js proxy to Laravel Sanctum stateful SPA authentication, with standard CSRF protection. No bearer token is exposed to the browser. The client may request an acting context, and the server validates the request against stored role profiles, organization memberships, and platform-admin records before accepting the context. Tenant scope fails closed when the acting context does not match the requested organization. Platform administration requires a separate platform context.

## DEC-016 — Founder-ready gate conditions

The Founder-ready gate opens only when all five conditions pass: foundation learning path completed with system-recorded evidence; project profile complete across problem, target customer, solution, business model, and funding ask; at least one problem evidence item confirmed by an Instructor or Mentor rather than self-declared; a verified Mentor confirms pitch readiness; and no mandatory revision request remains open. Evaluation runs from stored evidence after each related change, records history, and names the next missing condition. Manual checkbox completion does not open the gate.

## DEC-017 — Branch and pull-request workflow

Each task gets its own new branch, waits for acceptance, and merges through a pull request only after acceptance passes (one task, one branch). Feature work happens on a separate branch and merges through a pull request after approval. Direct pushes to the main branch are not used for feature work. Run and setup documentation stays current with every change that affects local ports, build steps, seed data, or acceptance accounts, and long-term conventions are recorded in repository documentation rather than chat history.

## DEC-018 — Learning hub and interface conventions

The Learning entry is a hub with Continue learning, a small joined-course preview, and explore highlights; full lists live on separate My courses and Explore pages reached through Explore actions on section title rows, with search, filters, and sorting there instead of on the hub. The two-column workspace belongs to one enrollment. Every input carries a clear localized placeholder, password inputs carry an in-input show/hide eye icon, the header bar keeps only a few main menus while the wide grouped mega menu carries the rest, and buttons, menus, and content components carry icons from one consistent inline SVG set where suitable.

## DEC-019 — Role identity and personal dashboards

Role switching uses localized role names, never raw keys. Each role has pre-designed avatar artwork; name-initial or colour-generated avatars are not used. Every role has a personal management page under `/me/{role}` fed by real API data, with honest empty or coming states where a later slice owns the data (investor portfolio, platform approvals and audit). EN/VI language switching lives in the avatar dropdown, with a compact header switch for guests, preserves the current path, and persists locally until an account-locale endpoint exists.

## DEC-020 — Hybrid enrollment and paid-course readiness

A course card opens the path detail page and official enrollment happens there. Quick-enroll on a card is allowed only for an open cohort when not yet enrolled, behind a confirmation summary. Enrolled cards show Enter course. Paid courses are part of the long-term design: price or free, purchased state, and call-to-action variants are designed into cards and detail pages from the start, while checkout ships only when real payment exists. Payment buys learning access and tools, never certificates, badges, or reputation.

## DEC-021 — Interface interaction conventions

Dropdowns close on outside click and Escape. Selects and menus use shadcn/ui-style primitives instead of raw HTML appearance. Buttons use a pointer cursor; section Explore actions are underlined-on-hover link-buttons. Raw enum keys never render as user-facing text. Role switching lists main roles once, with organization scope nested under the role. Every finished task ships an overview report, plus an acceptance checklist when acceptance is needed.

## DEC-022 — Investment commitment confirmation

Only verified investors can request a connection, and only to Founder-ready public projects. Self-investment in an own project is rejected. A commitment is proposed by either side of an accepted connection and becomes confirmed only after the investor side and the founding-team side confirm separately; one side alone leaves it partially confirmed. Confirmation moves the project stage to funded without changing gate evidence. Brewrise records commitments and holds no money. Commitment amount never affects reputation, badges, or gates; investor reputation grows from portfolio outcomes. Every transition writes status history, an audit log entry, and in-app notifications to the other side.

## DEC-023 — Local API performance and mobile navigation

The local API container serves with multiple PHP built-in-server workers, OPcache, and cached configuration/routes; a single worker serializes every concurrent request and makes the interface feel hung even when each query is fast. Endpoints read on every page stay column-limited and batch-loaded (no N+1), and the web client dedupes, briefly caches, and times out current-user requests so layout chrome never waits blank. On small screens navigation moves to a fixed bottom app bar with safe-area padding and app-style touch targets; the header stays compact and secondary destinations live in a menu sheet.

## DEC-024 — Public profile ownership and static-text-first rendering

The public social profile (`/profile/{id}`) and the personal management page (`/me`) are different surfaces with different labels and navigation. Only the profile owner can edit profile content or add external credentials; no other account, including platform administration, edits another profile through the profile API. Profile visibility is public, members-only, or private, enforced server-side. Badges are awarded from recorded evidence and always carry a trust label with provenance; external credentials remain self-declared until a verification flow exists. Reputation, badges, and certificates cannot be bought. Static interface text, including localized headings, renders on the first frame; skeleton placeholders reserve only regions waiting on server data, so clearing cache never turns static text into skeleton bars.

## DEC-025 — Idempotent first-clone boot

A fresh clone boots with one `docker compose up --build` and self-heals from interruption at any point. Every migration guards table, column, and index creation with existence checks, so a partially applied migration re-runs to completion; this includes framework tables, which are not exempt. The API entrypoint waits for the database, retries migrations and seeding a bounded number of times with clear logs, and exits non-zero on persistent failure; the API container restarts on failure at most five times so defects surface in logs instead of crash-looping. Sample seeding is idempotent and runs only when the database is empty or partially seeded. Deleting volumes (`docker compose down -v`) is a last-resort recovery for corrupted local state, never the documented fix for a boot defect.

## DEC-026 — Profile achievements, role picker pages, and avatar corner

Profile achievements read as two pill tabs in one container: achievements earned on Brewrise and personal achievements listed by the owner. Provenance labels appear inside badge details, not as chips across profile lists, and user-facing copy names Brewrise rather than an abstract system. Role switching never stacks organization expansion inside the avatar dropdown: the dropdown shows one row per role with an organization count, and a multi-organization role opens a dedicated organization picker page; mobile role switching uses a dedicated role picker page, and the management page carries no direct role-switching controls. Platform rules such as reputation that cannot be bought live on the terms page; profile screens carry a dismissible Brewbase introduction in the social zone instead of explainer cards. The avatar corner stays empty until an earned-badge showcase ships: a user-chosen earned badge mini and a tasteful frame, never a fixed role glyph and never purchasable.

## DEC-027 — Administration scope and audit reasons

Administration is its own layout zone with a sidebar, separate from the learning and social zones. Platform administration requires the explicit platform acting context and owns Mentor, Investor, and organization approval, platform rules, and account moderation. Organization administration requires the matching organization context and covers only that tenant: member management and tenant-scoped audit entries. An organization admin cannot grant global Mentor or Investor roles, edit badges, define platform rules, or read another tenant; scope fails closed at the API, not only in the interface. Every administrative decision requires a written reason, and the audit entry records actor, acting context, action, subject, reason, and time. Detailed verification, dispute workflows beyond account/organization moderation, and tenant self-registration remain deferred beyond Slice 1.

## DEC-028 — Separate administration workspace

Platform administration features live in a separate workspace application (`apps/admin`, host port 3004, own domain in deployment) for the platform control team, not inside the main platform. The main platform carries no administration route; role dashboards link out to the administration workspace. An administrator signing in to the main platform as a regular user is normal — one identity, many roles — but control features, approval queues, platform rules, moderation, and the audit log exist only in the administration workspace. Both applications share the session-cookie authentication and API; acting context stays explicit and every decision requires a reason recorded in the audit log. Project-wide conventions and constraints are recorded in repository documentation, in a new document or the fitting existing one. Acceptance happens on the task branch; merging follows a passed acceptance.
