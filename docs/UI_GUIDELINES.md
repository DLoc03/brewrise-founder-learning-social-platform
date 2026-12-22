# UI Guidelines

## Layout architecture

- **Brewrise showcase page:** the entry point, in a wide catalogue layout with audience segments, search, featured learning paths, instructors and mentors, organizations, and Founder-ready projects.
- **Home/feed:** closed until a real feed exists. An empty feed is never the entry.
- **Social zone:** LinkedIn-style three columns for profile, groups, people discovery, and organizations.
- **Learning:** a wide two-column workspace with the path outline on the left and lesson or assignment content in the center. Progress and the next gate remain visible.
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
