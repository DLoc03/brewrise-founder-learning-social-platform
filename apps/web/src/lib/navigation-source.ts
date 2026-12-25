/**
 * Source context for cross-layer navigation (Public / Private /
 * Protected). Links leaving a space carry ?from=<source>; the target
 * page's back link returns to that exact origin instead of a generic
 * platform page, so users never lose their layout layer.
 */
export type NavigationSource =
  | "learning-space"
  | "brewrise-space"
  | "mentor-space"
  | "investor-space";

export const SOURCE_TARGETS: Record<NavigationSource, { href: string; labelKey: string }> = {
  "learning-space": { href: "/me/learner", labelKey: "backToLearningSpace" },
  "brewrise-space": { href: "/me", labelKey: "backToBrewriseSpace" },
  "mentor-space": { href: "/me/mentor", labelKey: "backToMentorSpace" },
  "investor-space": { href: "/me/investor", labelKey: "backToInvestorSpace" },
};

export function withSource(href: string, source?: NavigationSource | null): string {
  if (!source) return href;
  return `${href}${href.includes("?") ? "&" : "?"}from=${source}`;
}

export function parseSource(value: string | null | undefined): NavigationSource | null {
  return value && value in SOURCE_TARGETS ? (value as NavigationSource) : null;
}
