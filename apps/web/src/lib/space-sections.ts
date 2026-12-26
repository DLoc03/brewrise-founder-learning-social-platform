/**
 * Teaching-space sections live in the single Protected sidebar (see
 * docs/UI_GUIDELINES.md, Layout layers) — never in a second inner
 * sidebar. Flat order (Bước 5): Tổng quan / Chấm bài / Lớp học /
 * Bài tập / Khóa học, no groups.
 *
 * Overview, queue, assignments and courses are sections of the
 * workspace page chosen through `?section=` (deep-linkable,
 * Back-friendly) plus this event for same-page clicks. Classes is
 * its own route (/me/instructor/classes and /classes/[id]); the
 * legacy `?section=learners` (and `?section=classes`) maps onto it.
 */
export const TEACHING_SECTIONS = ["overview", "queue", "classes", "assignments", "courses"] as const;
export type TeachingSection = (typeof TEACHING_SECTIONS)[number];

export const TEACHING_SECTION_EVENT = "brewrise:teaching-section";
/** Fired after a review so the sidebar pending badge re-reads its count. */
export const PENDING_REVIEWS_EVENT = "brewrise:pending-reviews-changed";

export function isTeachingSection(value: string | null | undefined): value is TeachingSection {
  return Boolean(value && (TEACHING_SECTIONS as readonly string[]).includes(value));
}

/** Pure mapping so route/section rules stay unit-testable. */
export function teachingSectionFromPathSearch(pathname: string, search: string): TeachingSection {
  // Sub-routes belong to their section so the sidebar stays lit.
  if (/\/me\/instructor\/classes(\/|$)/.test(pathname)) return "classes";
  if (/\/me\/instructor\/assignments(\/|$)/.test(pathname)) return "assignments";
  if (/\/me\/instructor\/courses(\/|$)/.test(pathname)) return "courses";
  const section = new URLSearchParams(search).get("section");
  // Legacy learners section was replaced by Lớp học (Bước 4).
  if (section === "learners") return "classes";
  return isTeachingSection(section) ? section : "overview";
}

export function teachingSectionFromLocation(): TeachingSection {
  if (typeof window === "undefined") return "overview";
  return teachingSectionFromPathSearch(window.location.pathname, window.location.search);
}

/** True on the workspace page itself, where sections swap in place. */
export function isTeachingWorkspacePath(pathname: string): boolean {
  return pathname === "/me/instructor" || pathname === "/me/organization_admin";
}

/**
 * Where a sidebar/quick-search section click goes. On the workspace
 * page overview/queue/assignments/courses swap in place (null);
 * classes always opens its route, and from any sub-route every
 * section navigates back to the workspace page (organization-admin
 * space keeps its own base for in-place sections).
 */
export function teachingSectionHref(
  section: TeachingSection,
  pathname: string,
): string | null {
  if (section === "classes") return "/me/instructor/classes";
  if (isTeachingWorkspacePath(pathname)) return null;
  const base = pathname.startsWith("/me/organization_admin") ? "/me/organization_admin" : "/me/instructor";
  return section === "overview" ? base : `${base}?section=${section}`;
}

/** Update the URL in place and notify the sidebar/workspace pair. */
export function selectTeachingSection(section: TeachingSection) {
  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    if (section === "overview") url.searchParams.delete("section");
    else url.searchParams.set("section", section);
    // Section-only params from another section must not leak across.
    if (section !== "assignments") {
      url.searchParams.delete("course");
      url.searchParams.delete("filter");
    }
    if (section !== "queue") url.searchParams.delete("assignment");
    window.history.pushState(null, "", url);
    window.dispatchEvent(new CustomEvent<TeachingSection>(TEACHING_SECTION_EVENT, { detail: section }));
  }
}
