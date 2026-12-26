/**
 * Teaching-space sections live in the single Protected sidebar (see
 * docs/UI_GUIDELINES.md, Layout layers) — never in a second inner
 * sidebar. The sidebar and the workspace content stay in sync through
 * the `?section=` query (deep-linkable, Back-friendly) plus this event
 * for same-page clicks, which do not remount the workspace.
 */
export const TEACHING_SECTIONS = ["overview", "courses", "assignments", "queue", "learners"] as const;
export type TeachingSection = (typeof TEACHING_SECTIONS)[number];

export const TEACHING_SECTION_EVENT = "brewrise:teaching-section";

export function isTeachingSection(value: string | null | undefined): value is TeachingSection {
  return Boolean(value && (TEACHING_SECTIONS as readonly string[]).includes(value));
}

export function teachingSectionFromLocation(): TeachingSection {
  if (typeof window === "undefined") return "overview";
  // Assignment detail routes belong to the assignments section.
  if (/\/me\/instructor\/assignments\//.test(window.location.pathname)) return "assignments";
  const section = new URLSearchParams(window.location.search).get("section");
  return isTeachingSection(section) ? section : "overview";
}

/** Update the URL in place and notify the sidebar/workspace pair. */
export function selectTeachingSection(section: TeachingSection) {
  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    if (section === "overview") url.searchParams.delete("section");
    else url.searchParams.set("section", section);
    window.history.pushState(null, "", url);
    window.dispatchEvent(new CustomEvent<TeachingSection>(TEACHING_SECTION_EVENT, { detail: section }));
  }
}
