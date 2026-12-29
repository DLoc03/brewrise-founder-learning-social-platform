"use client";

/**
 * A3 fold-in: changing route or tab scrolls back to the top, while
 * Back/Forward (popstate) keeps the browser-restored position and
 * filters. Tab changes in this app are URL search-param changes made
 * through history.pushState/replaceState (class detail, assignment
 * detail, teaching sections, curriculum selection), so those calls are
 * observed too — a same-URL push (unsaved-changes guard) is ignored.
 */
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const TAB_PARAMS = ["tab", "section", "lesson", "assignment"];

/** Route + tab identity; filter-only param changes must not scroll. */
function routeKey(url: string): string {
  const parsed = new URL(url, "http://brewrise.local");
  const tab = TAB_PARAMS.map((name) => `${name}=${parsed.searchParams.get(name) ?? ""}`).join("&");
  return `${parsed.pathname}?${tab}`;
}

export function ScrollTopOnNavigate() {
  const pathname = usePathname();
  const lastUrl = useRef<string | null>(null);
  const fromPopState = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("scrollRestoration" in window.history) {
      // Manual: we scroll to top ourselves except on Back/Forward,
      // where the saved position below is restored explicitly.
      window.history.scrollRestoration = "manual";
    }
    const positions = new Map<string, number>();
    lastUrl.current = window.location.pathname + window.location.search;

    const remember = () => {
      if (lastUrl.current) positions.set(lastUrl.current, window.scrollY);
    };
    const onUrlChange = () => {
      const next = window.location.pathname + window.location.search;
      if (next === lastUrl.current) return;
      const routeChanged = lastUrl.current === null || routeKey(next) !== routeKey(lastUrl.current);
      remember();
      lastUrl.current = next;
      if (!routeChanged && !fromPopState.current) return;
      if (fromPopState.current) {
        fromPopState.current = false;
        const saved = positions.get(next);
        if (typeof saved === "number") window.scrollTo({ top: saved, behavior: "instant" as ScrollBehavior });
        return;
      }
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    };
    const onPopState = () => {
      fromPopState.current = true;
      // Let the router/render settle, then restore for the new URL.
      requestAnimationFrame(onUrlChange);
    };

    const originalPush = window.history.pushState.bind(window.history);
    const originalReplace = window.history.replaceState.bind(window.history);
    window.history.pushState = (...args: Parameters<History["pushState"]>) => {
      remember();
      originalPush(...args);
      onUrlChange();
    };
    window.history.replaceState = (...args: Parameters<History["replaceState"]>) => {
      originalReplace(...args);
      onUrlChange();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.history.pushState = originalPush;
      window.history.replaceState = originalReplace;
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  // App-router navigations (Link/router.push) change the pathname
  // without going through the patched history methods above in every
  // case; scroll top for those, but not for the initial mount.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const next = window.location.pathname + window.location.search;
    if (next === lastUrl.current) return;
    // Back/Forward: leave lastUrl for the popstate handler, which
    // restores the saved scroll position for the target URL.
    if (fromPopState.current) return;
    const routeChanged = lastUrl.current === null || routeKey(next) !== routeKey(lastUrl.current);
    lastUrl.current = next;
    if (!routeChanged) return;
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return null;
}
