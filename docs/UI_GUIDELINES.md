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

## Header menu and icons

- The top header bar keeps only a few main menus (Brewrise, Learning, Projects & Pitch). Everything else lives in the grid mega menu and the avatar dropdown; duplicating the full menu in the bar is avoided.
- The header grid menu is a grouped mega menu, never a plain text list: wide enough for the create column to breathe, an in-menu search field with placeholder, feature groups, and each feature shown as icon + name + one-line description. Create actions live in a separate tinted column. Features without a page yet carry a localized coming-soon badge instead of a dead link.
- Icons come from one consistent inline SVG set (24px grid, 1.8 stroke, rounded caps) in `apps/web/src/components/icons.tsx`. No emoji as interface icons and no heavy icon dependency without a recorded need.
- Buttons, menu items, section headings, and status rows carry a suitable icon where it aids scanning: primary actions, create actions, navigation, progress, trust, and completion states. Icons support the label and never replace required text.

## Roles, avatars, and personal dashboards

- Role wording is user-facing, never raw keys: the avatar dropdown says "Switch role", lists localized role names (Learner, Mentor, Instructor, Investor, Organization admin, Platform admin), and shows the organization name as secondary detail for organization memberships.
- Each role has a pre-designed avatar artwork (fixed scene per role in `apps/web/src/components/role-avatar.tsx`). Avatars are never generated from a person's name initial or a colour hash. The header avatar, dropdown summary, role-switch rows, and member lists all use the role artwork for the acting role.
- Every role has a personal management page under `/me/{role}` (personal overview at `/me`): Learner tracks joined courses, progress, and journey; Instructor tracks teaching organizations, paths, cohorts, and the review queue; Mentor tracks invited projects; Investor tracks the portfolio (honest coming state until investor connection ships) and Founder-ready projects; Organization admin tracks managed organizations and members; Platform admin tracks platform overview. Dashboards show real API data only — empty or coming states instead of invented numbers. Switching role in the avatar dropdown lands on that role's dashboard.

## Language switcher

- EN/VI switching lives primarily inside the avatar dropdown; guests see a compact switch in the header. Switching preserves the current path and persists the choice in the locale cookie and local storage until an account-locale endpoint exists.
