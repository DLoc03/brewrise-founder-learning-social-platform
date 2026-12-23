# UI Guidelines

## Layout architecture

- **Brewrise showcase page:** the entry point, in a wide catalogue layout with audience segments, search, featured learning paths, instructors and mentors, organizations, and Founder-ready projects.
- **Home/feed:** closed until a real feed exists. An empty feed is never the entry.
- **Social zone:** LinkedIn-style three columns for profile, groups, people discovery, and organizations.
- **Learning hub:** the Learning entry is a hub, never a single course. Order: Continue learning (one prominent in-progress enrollment, one click into the next lesson or missing condition), My courses (every enrollment with path, cohort, organization, progress, and next missing condition or completed state), then Explore paths (public paths showing the attainable gate instead of price, organization, module count, and cohort state; enrollment only while a cohort is open). Empty states invite enrollment instead of showing a blank page. Completed courses stay in My courses with a review action and leave Continue learning.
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

- The header grid menu is a grouped mega menu, never a plain text list: an in-menu search field with placeholder, feature groups, and each feature shown as icon + name + one-line description. Create actions live in a separate tinted column. Features without a page yet carry a localized coming-soon badge instead of a dead link.
- Icons come from one consistent inline SVG set (24px grid, 1.8 stroke, rounded caps) in `apps/web/src/components/icons.tsx`. No emoji as interface icons and no heavy icon dependency without a recorded need.
- Buttons, menu items, section headings, and status rows carry a suitable icon where it aids scanning: primary actions, create actions, navigation, progress, trust, and completion states. Icons support the label and never replace required text.
