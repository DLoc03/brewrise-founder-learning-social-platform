# UI Guidelines

## Layout architecture

- **Brewrise showcase page:** the entry point, in a wide catalogue layout with audience segments, search, featured learning paths, instructors and mentors, organizations, and Founder-ready projects.
- **Home/feed:** closed until a real feed exists. An empty feed is never the entry.
- **Social zone:** LinkedIn-style three columns for profile, groups, people discovery, and organizations.
- **Learning hub:** the Learning entry is a hub, never a single course, and never a crowded catalogue. It shows Continue learning, a preview of a few joined courses, and a few explore highlights with organization/gate category chips for content diversity. No search field lives on the hub. Every section title row carries an Explore action with a right arrow at the far right, opening a separate page: My courses (`/learning/my`, every enrollment with search, status/organization filters, and sorting, then one click into the course workspace) and Explore paths (`/learning/explore`, search, organization/gate filters, open-cohort toggle, and sorting; cards show the attainable gate instead of price). Hub previews stay small so large data volumes never degrade the hub. Empty states invite enrollment instead of showing a blank page.
- **Course workspace:** each enrollment opens its own wide two-column workspace at `/learning/{enrollmentId}` with the path outline on the left and lesson or assignment content in the center. Progress and the next missing condition remain visible, with a clear route back to the Learning hub.
- **Project and Pitch:** a wide evidence layout with the gate checklist and investor connection on one side, feedback and evidence on the other.
- **Administration:** its own sidebar, never forced into the social frame.
- Brewbase promotion appears only in the social zone and on the Brewrise showcase page, labelled and dismissible. It never appears inside lessons, pitch review, or evaluation.

## Brand

- Logo: connected letters **Br** in a rounded navy box, with a small amber dot at the rising end of the `r`.
- Primary navy: `#123B6D`.
- Text ink: `#0B2239`.
- Page background: `#F5F7FA` with white cards.
- Amber `#F2A33C` is a small accent for the logo dot, gate achievement, and Founder-ready moments only.
- Teal `#0F766E` is reserved for verified and confirmed trust states.
- Headings use Plus Jakarta Sans. Body and interface text use Inter.

## Surface language

Elements use almost no borders and no shadows. Separation comes from three background layers — page, tinted panel, white card — plus spacing and rounded corners. Borders remain only where function requires them: inputs, focus states, and essential row hairlines.

**Instructor area exception (scoped):** Bento cards in the instructor workspace (`/me/instructor...`) are borderless white cards with no shadow, like the rest of the platform; only dropdown menus carry a light shadow so they lift over white content. Inputs and selects use a light border for contrast. Instructor sidebar order is Tổng quan, Khóa học, Lớp học, Bài tập, Chấm bài; Lớp học is the per-class hub (Học viên/Bài tập/Chấm bài/Hạn nộp) while outer Bài tập/Chấm bài remain cross-class shortcuts showing the same data. In Vietnamese instructor screens, cohorts are labelled "Lớp" (English keeps "Cohort") via instructor-specific i18n keys; code, API and database names stay `cohort`. Instructor dates in Vietnamese render `dd/MM/yyyy HH:mm` (24h) through `lib/instructor-datetime.ts`.

Pastel tints carry fixed semantic meaning. They are not decorative rainbow fills.

## Scrollbars

Never use raw default HTML scrollbars. Scrollbars are thin, rounded, mobile-style, and without end arrows. Split rendering engines with `@supports selector(::-webkit-scrollbar)` because Chrome 121+ disables WebKit scrollbar rules when standard scrollbar properties are set.

The left sidebar and suitable secondary containers reveal their scrollbar only on hover. Content must not jump when the scrollbar appears.

## Internationalization

English is the default locale and Vietnamese is supported from the start. Interface strings live in locale files, never hard-coded in components. Dates, numbers, and currency use locale-aware formatting.

## Inputs and forms

- Every input and textarea carries a clear, localized placeholder that shows the expected content or an example value. A label alone is not a placeholder.
- Security inputs such as passwords carry a show/hide eye icon inside the input, with a localized accessible label and pressed state. Toggling visibility never submits the form.
- Focus states stay visible through the navy ring. Input text uses the ink colour; placeholder text stays muted.
- Contrast: inputs, selects and textareas are always white with a visible navy border (base styles in `globals.css`), so a field never sinks into a white card or the mist page background. Content cards are white on the mist page; nested panels inside a white card use mist or a tint, never white-on-white. Check this actively before handover.

## Header menu and icons

- The top header bar keeps only a few main menus (Brewrise, Learning, Projects & Pitch). Everything else lives in the grid mega menu and the avatar dropdown; duplicating the full menu in the bar is avoided.
- The header grid menu is a wide grouped mega menu, never a plain text list: an in-menu search field with placeholder (signed-in Private surface only; guests never see menu search), clear group titles, and each feature shown as icon + name + description, with the item list scrolling inside the panel when it grows tall. Create actions live in a separate tinted column. Features without a page yet carry a localized coming-soon badge instead of a dead link.
- Icons come from one consistent inline SVG set (24px grid, 1.8 stroke, rounded caps) in `apps/web/src/components/icons.tsx`. No emoji as interface icons and no heavy icon dependency without a recorded need.
- Buttons, menu items, section headings, and status rows carry a suitable icon where it aids scanning: primary actions, create actions, navigation, progress, trust, and completion states. Icons support the label and never replace required text.

## Roles, avatars, and personal dashboards

- Role wording is user-facing, never raw keys: the avatar dropdown says "Switch role", lists localized role names (Learner, Mentor, Instructor, Investor, Organization admin, Platform admin), and shows the organization name as secondary detail for organization memberships.
- Each role has a pre-designed avatar in one consistent flat style (`apps/web/src/components/role-avatar.tsx`): a faceless bust portrait on a solid vibrant background, simple geometric shapes, subtle two-tone shading, and a soft shadow ellipse at the base. Roles differ by background colour, clothing, hair, and in-figure details (graduation cap, glasses, tie, keycard) so they stay distinguishable at 32px. Avatars are never generated from a person's name initial or a colour hash. The header avatar, dropdown summary, role-switch rows, and member lists all use the role artwork for the acting role.
- Every role has its own space under `/me/{role}` inside Brewrise Space: Learning space (joined courses, suggested paths, journey), Teaching space (managed courses, assignments, grading queue, learners of the acting organization), Mentoring space (invited projects), Investing space (portfolio and Founder-ready projects), Organization space (acting organization and members, view-only teaching data), Platform space (platform overview, linking to the separate administration workspace). Spaces show real API data only — empty or coming states instead of invented numbers. Switching role in the avatar dropdown lands on that role's space.

## Language switcher

- EN/VI switching lives primarily inside the avatar dropdown; guests see a compact switch in the header. Switching preserves the current path and persists the choice in the locale cookie and local storage until an account-locale endpoint exists.

## Dropdowns, selects, and actions

- Every dropdown and menu closes on outside click and on Escape, and closes after navigation or selection. Chevron icons carry proper padding and never touch the control edge.
- Selects and dropdown menus use shadcn/ui-style primitives (`apps/web/src/components/ui.tsx`: listbox select, dismiss hook, confirm dialog) on the existing Tailwind setup. Raw HTML select/menu appearance is not used.
- Buttons show a pointer cursor on hover. Section Explore actions are link-buttons: text with a right arrow, underlined on hover, never filled pills. Filled buttons stay reserved for primary in-page actions.
- Raw enum keys never reach the screen. Gates, statuses, stages, and roles render localized display text everywhere: chips, filters, cards, and dashboards.

## Role switching without repetition

- The avatar dropdown lists main roles only, one row per role, with an organization count as secondary detail. No stacked nested expansion: choosing a role that spans several organizations opens a dedicated organization picker page (`/me/switch/{role}`), and mobile role switching opens a dedicated role picker page (`/me/switch`). Single-organization and global roles switch directly. The management page carries no direct role-switching controls. The server validates every acting context against stored memberships before accepting it; tenant scope fails closed.

## Learning content diversity and path detail

- The Learning hub follows one job per section with at most about four cards visible, alternating white and tinted bands, and diverse section types: continue learning, joined-course preview, paths with open cohorts, free starter paths, founder-stage cards, organization topic tiles, an evidence proof band with live counts only, honest learner-story and stage-quiz teasers. Invented numbers, ratings, and quotes are never shown.
- Explore leads with curated collections, then the full filterable catalogue with result counts per filter option, a visible active-filter count, clear-all, and view-all links that resolve to pre-filtered catalogue URLs.
- Enrollment is hybrid: a course card opens the path detail page, and official enrollment happens there. Quick-enroll on a card appears only when a cohort is open and the learner is not enrolled, and always passes a confirmation summary of cohort, organization, and attainable gate. Enrolled cards show Enter course.
- The path detail page carries a sticky mini-header with title, anchor tabs, and the enrollment call to action; a stat strip; what-you-learn checklist; skill pills; expandable numbered curriculum; instructors; the evidence the path creates; honest review state; and FAQ accordions.
- Paid courses are designed in from the start: price or free display slot on card and detail, purchased state, and call-to-action variants per free, paid, and purchased. Payment itself stays clearly labelled as not yet available until a real checkout exists; no fake checkout. Payment buys learning access and tools, never certificates, badges, or reputation.

## Delivery reporting

- Every finished task is delivered with an overview report. When acceptance is needed, an acceptance checklist accompanies the delivery, with concrete actions and expected results per item, sample accounts up front, and known limitations listed separately from defects.


## Metadata, favicon, and role avatars

- Every main route carries localized EN/VI page title and description metadata with OpenGraph and Twitter basics; titles use the `%s | Brewrise` template except the showcase home title.
- The favicon/app icon is the Br mark: navy rounded box, white Br, small amber dot (`apps/web/src/app/icon.svg`), wired through Next metadata icons.
- Role avatars are a pre-designed set in the flat faceless bust style: solid vibrant background per role, geometric shapes, two-tone shading, soft base shadow, drawn as SVG components with an empty corner reserved for a future user-chosen earned-badge mini and avatar frame. Avatars are never generated from a person's name, initials, or a colour hash.

## Mobile app bar

Small screens use a fixed bottom app bar (Brewrise, Learning, Projects, Manage, Menu) with safe-area inset padding, minimum 44px touch targets, an active pill indicator, and a menu sheet for secondary destinations. Page content carries bottom padding so the bar never covers it. From the medium breakpoint up, the header navigation replaces the app bar.

The mobile header fits 320px without horizontal scroll: logo mark, grid menu, and one fixed-size account slot only. The wordmark hides below 420px, and the guest language switcher moves into the mobile menu sheet (signed-in users keep it in the avatar dropdown). The login button never wraps or clips. Mega menu and account dropdown render as inset sheets on small screens so they cannot overflow either edge. Pages use `overflow-x: clip`, shrinkable (`min-w-0`) flex children, and phone-sized headings; no page scrolls sideways at 320px or 375px.

## No flicker, no layout shift

Reload must not flash the avatar area. A last-known user snapshot (display name and acting context only, nothing sensitive) persists in localStorage and a readable cookie; the server layout renders the identical role avatar on first paint and `/auth/me` revalidates behind it, swapping only when something actually changed. Guests with no snapshot see the login button immediately. Logout and a server-confirmed guest result clear the snapshot; transient errors keep it. The account slot is a fixed 40px box in every state.

Role switching must not push content around: the dashboard renders a skeleton with the same reserved dimensions (header card, role nav, stat row, content section) instead of a loading line, keeps the previous dashboard payload across role switches and revalidates behind it, preserves scroll position on dashboard role navigation, reserves stat-card height, and shows transient messages as a fixed toast rather than an in-flow banner.

## Skeleton loading

Every route reserves its final geometry while loading, following the YouTube/Facebook/Coursera standard: same container, heading block, filter row, card grid, and panel dimensions, built from shared skeleton primitives (card, text bars, avatar circle, pills, search/filter row, card grid) with reserved minimum heights. A single loading line is never acceptable. Skeletons become visible only after about 200ms; faster responses swap straight to content with no visible flash, while the reserved space prevents height collapse during the delay. Back navigation, role switches, and refetches keep previous content on screen and revalidate behind it (stale-while-revalidate) instead of returning to a loader. The header and avatar/menu slot stay reserved and unmoving in every loading state. Request speed still matters: fast enough that no flash is visible is acceptable, and skeletons cover the rest.

## Public profile versus Brewrise Space

The public social profile (`/profile/{id}`) is the LinkedIn-like evidence surface other people view: identity, role capabilities, achievements, projects, organizations, and journey timeline. Achievements use pill tabs in one container — Brewrise achievements (earned badges) and personal achievements (owner-listed external credentials) — and provenance labels appear only inside badge details. User-facing copy names Brewrise, never an abstract system. Brewrise Space (`/me/{role}`) is the separate role workspace where the account owner tracks courses, projects, and role data. Navigation labels keep the two distinct: Profile opens the public profile, the space name (Learning space, Teaching space, ...) opens that role workspace. Only the owner sees edit controls on a profile, with the edit action prominent under the headline, and the API enforces owner-only editing regardless of interface state. Guests see a limited preview (name, headline, avatar role) with a sign-in prompt; achievements, projects, journey, and organizations require sign-in and are withheld in the API payload, not merely hidden in the interface. Role display on the profile is header chips for active roles with a verified mark when earned; detailed verification and contribution status belongs to the role space. Platform rules live on the terms page (`/terms`); profile screens carry a dismissible Brewbase introduction in the social zone instead of explainer cards.

## Static text first

Static interface text — localized headings, section titles, labels, and navigation — paints on the first frame, including after a cache clear. Skeleton placeholders reserve only regions waiting on server data (cards, lists, timelines, statistics). A loading shell never replaces static text with skeleton bars; route loading states render real static headings above data-region skeletons. Public pages render content on the server for search engines; skeletons never hide indexable content.

## Validation, toasts, and no layout push

Every form shows validation errors clearly at the field that failed, in the interface language, with reserved error-slot height so showing or clearing an error never shifts surrounding elements. Client-side checks run before submit; API 422 field errors map back onto the same fields. Success and failure feedback is an overlay toast that floats above content and auto-dismisses — never an in-flow banner that pushes the page (lesson layout included). Native browser validation bubbles are not the error surface (`noValidate` forms with explicit field errors).

Validation copy is field-specific and meaningful, never generic. There is no shared "this field is required", "invalid value", or bare minimum-length message: each message names its field and what to enter (for example "Enter feedback explaining what to revise.", "Enter your submission content with its evidence.", "Enter the commitment amount."), and length messages name the field too ("Submission content must be at least 10 characters, including its evidence."). This holds for every form in the web and admin apps — auth, submission, instructor review, project profile/evidence/feedback, credentials, commitment terms, and admin decision/rule/member reasons. API 422 responses map to the same field-specific localized copy; raw server validation strings and generic fallbacks never reach a field.

Toasts are white cards: only the icon, the title, and the countdown indicator carry the status colour (success, error, warning, info); the body text stays neutral. Every toast is specific to the action that produced it, with a coloured title naming the outcome and a body explaining what happened and what to do next — never a generic "Done" or "Something went wrong". Success toasts name the completed action (lesson completed, assignment submitted or resubmitted, enrollment, review published, commitment proposed/confirmed/declined, profile saved, admin decision recorded, and so on). Failure toasts name the failed action and the recovery step, and note when typed input is still in place. Validation blocks use the warning tone with a title naming the form or field group that needs fixing, alongside the field errors themselves.

## Lesson workspace and sequential unlock

The course workspace is a curriculum sidebar plus content pane: numbered modules in order, lessons and their module's assignments interleaved in curriculum order, progress summary above. Learning is sequential — the first incomplete lesson is current, later lessons are locked with a lock and the reason shown, completed lessons stay freely revisitable, and an assignment unlocks when its module's lessons are complete. The API enforces the same order; the interface lock is not the only guard. Only the selected lesson or assignment renders in the content pane. A revision request shows the instructor feedback to the learner, who resubmits as a new attempt; attempt history is kept and visible.

After a lesson is marked complete — and whenever a completed lesson is revisited — a primary "Go to the next lesson" (or "Go to the next assignment") button selects the next unlocked item in curriculum order that still needs work. When nothing remains, a completion card states that all course content is done instead of offering a dead-end button.

Assignment states are visually distinct everywhere they appear (sidebar chip, latest-submission chip, and status card): waiting for grading is navy, passed is teal, and revision requested is amber, each with its localized label. Only a submission still waiting to be graded shows the waiting message ("Waiting for your instructor to grade this."); passed and revision-requested assignments show only their own status and feedback, never the waiting copy. Instructor feedback renders as a prominent tinted card with an icon, an "Instructor feedback" label, a state title (revision requested or confirmed passing), and readable feedback text — amber for revision, teal for approved. Resubmission is gated against accidental spam: a submitted assignment hides the resubmit textarea behind an explicit "Resubmit" button (prominent when a revision was requested, quiet while waiting for grading), which reveals the input with submit and cancel; an approved assignment offers no resubmission at all.

## Grading queue

Instructor grading is one global queue across every course taught in the acting organization: status tabs (Pending, Graded, Revision requested, All) with counts, course and assignment filters, learner search, oldest waiting first, one row per current attempt. Review is a two-pane screen — submission with learner, course, module, attempt, and prior reviews beside the feedback form — with approve, request revision (feedback required, error shown at the field), and publish & next keeping the queue scope. Assignment configuration stays inside the course; only grading is centralized.

## One mobile menu layer

Mobile has exactly one menu layer: the bottom app bar and its Menu sheet with secondary destinations only (no duplicates of app-bar destinations). The header grid mega-menu is desktop-only.


## Instructor workspace and assignment management (A1)

- Instructor surfaces live in the Teaching space with five sections — Overview, My courses, Assignments, Grading queue, Learners — one job per section, chosen in the single Protected sidebar (grouped/collapsible, `?section=` deep links; horizontally scrolling menu row on mobile without page overflow), never a second inner sidebar; honest empty states, no invented numbers. The organization scope is the acting context chosen in the role/organization switcher: the space shows exactly that organization (name shown, never re-chosen with in-space organization pills); without a chosen organization it prompts to the picker.
- Assignment states (draft, published, archived), required/optional, applied deadline, late policy, attempts used/left, and late flags are labelled in text, never colour alone. Organization admins see the same workspace view-only.
- Learner course sidebar carries Path/Learners/Discuss taskbar tabs; Discuss stays an honest coming state until the relationship slice. A bookmarked lesson with an optional note offers quick jump in long curricula.

## Curriculum ordering

- Instructor assignment management groups by course, then chapter. Inside a chapter, lessons and assignments each reorder by drag handle (insert at the drop target) or by a Position picker whose options name the item currently occupying each position (choosing one swaps the two). Chapters reorder the same way inside their course.
- Ordering saves immediately: the client sends the complete ordered id list for the scope and the server renumbers positions 1..n, so duplicates cannot occur. A failed save restores the previous order and says so in a toast.
- No numeric order field in forms: a new assignment appends at the end of its chapter and is then moved in the list. While a status filter hides items, reordering is paused with an explanatory note, because a partial list must never be renumbered.

## Layout layers

Brewrise is a social platform; layout is layered by audience and no single layout wraps every page. Three terms are used consistently:

- **Public** — pages viewable from outside: guest showcase, public profiles, terms, sign-in/register. Platform header with discovery navigation and guest language switcher, content-first pages, SEO metadata. Guests see limited previews where content is members-only.
- **Private** — signed-in member surfaces (social and learning: learning hub, course workspace, projects, profile interactions): platform header with account/role avatar menu and mobile app bar; identity, acting role, and organization context stay visible and stable without flicker or layout shift.
- **Protected** — management pages belonging to one role only: the Brewrise Space role spaces at `/me/{role}` (Learning, Teaching, Mentoring, Investing, Organization, Platform). Alibaba-style centered frame: header, sidebar, and content share one max-width container on the mist background — the sidebar never hugs the viewport edge while narrow content floats in the middle, and small-PC widths keep the grid without overflow or wrong wrapping. The Protected header is a white sticky bar inside the container carrying brand, current space name, working organization, quick-search shortcuts, language, and avatar; the sidebar below it carries navigation only, so nothing is named twice. Exactly **one sidebar**, sticky inside the container so navigation never drifts away; grouped menus (role spaces held; inside the Teaching/Organization space its sections — Overview, My courses, Assignments, Grading queue, Learners, deep-linked with `?section=`) open as flyout panels to the right on hover/click instead of expanding downward and pushing content. A second inner sidebar inside the content is forbidden. The sidebar footer is compact — one main menu back to the platform. On mobile the sidebar becomes a horizontal scrolling menu row under the header. **Không gian Brewrise (common space, `/me`) is fully separate from the role spaces** — its own light top-bar layout, menu, and navigation around an overview dashboard (current path progress, roles and organizations held, entries into each role space), visually distinct from the navy sidebar shell so the two are never confused; it borrows no role-space menu, and role work happens only inside role spaces. The public Profile stays the account's outward face, distinct from both. The avatar dropdown stays compact: profile, the current role space, and Switch role rows labelled by space name. Platform administration remains a further separate workspace application on its own domain.
- **Header quick search** — quick menu search lives only on Private and Protected surfaces: signed-in platform (Private) and role-space (Protected) headers carry a quick-search box listing the menus/pages of the current space; typing filters (diacritic-insensitive), clicking a result or pressing Enter jumps straight to that page/section. The Public guest header carries no quick search at all — neither the header box nor the mega menu's in-menu search field — and it appears only after a user is confirmed, never on a bare session hint. Headers carry no shadow — separation comes from background layers and hairline rings only. The input uses a light gray (mist) fill with a visible border on any header surface, never sinking into the background; language switcher and avatar sit beside it. Exactly one language switcher is visible at a time: the account slot owns it (compact beside Log in for guests, inside the avatar dropdown when signed in) — headers never render a second one. Other navigation surfaces (mega menu, mobile app bar) list only public destinations for guests; private destinations appear only after a user is confirmed.
- **Standalone switcher** — role/organization switching (`/me/switch`, `/me/switch/{role}`) belongs to none of the layers above: no sidebar, no header, only a centered chooser card (account-chooser style) listing roles, then organizations. Choosing one sets the acting context and lands in that role's Protected space; organization scope is never re-chosen inside a space.

- Card nesting: headings and descriptions sit on the page background; only section content is a white card. Never stack card inside card inside card — an expanded panel inside a white row uses a tinted surface or a hairline divider, and tables sit directly in their single card.
- Cross-layer navigation keeps source context: links leaving a Protected role space (or the common Brewrise Space) to Private/Public pages carry `?from=<source>`, and the target back link returns to that exact space. Generic platform back links are only for arrivals without a source.
- Inline editing: editing a list row expands the form at that row, never at the top of the list where the user cannot see it open.

## Surface contrast

Inputs, content cards, and interface items must contrast clearly with the surface behind them and never sink into it. An input on a white card keeps a white background with a visible border and a clear focus ring; white content cards sit on the mist page background; sub-items inside a white card use a mist surface or a hairline divider, never a white card nested in a white card. Check contrast actively before handoff, including select and text inputs in inline edit forms.

### Borders and shadows

Separation comes from background tint, spacing and rounded corners. Decorative borders, rings and shadows are limited system-wide; borders remain only where functional: focus and error states, selected state, and faint table/section dividers. Inputs keep contrast through a white or light-gray background against their surface, never by relying on a border alone.

## A2 feedback batch (2026-12-26)
- Sidebar menus split into smaller groups (Operations / Teaching work / People); flyouts stack above content and search.
- Light borders are allowed on inputs/elements; never nested bordered cards. Selects stay visible on white and mist.
- Quick-search dropdowns are scoped to the current private role/page and carry a light shadow over white content.
- Lesson viewed item is in the URL (`?lesson=` / `?assignment=`); reload reopens the viewed item. Continue goes to the item after the furthest completed lesson. No manual bookmark; Learners tab hidden until social features.
- Rich editor headings have levels H1/H2/H3 for a future in-lesson mini TOC; editor has a light border.
- Allowed file types are grouped (documents, spreadsheets/data, media, archives) with group quick-select and select-all.
