"use client";

import { useEffect, useState } from "react";
import { usePathname } from "@/i18n/navigation";
import { AUTH_CHANGED_EVENT, fetchMeState, type UserSnapshot } from "@/lib/auth";

/**
 * Whether a user is confirmed signed in, for showing/hiding private
 * destinations in navigation. A snapshot is a known user (same
 * first-paint rule as AccountMenu); a bare session hint is not proof,
 * so guests never see private pages while auth resolves. Errors keep
 * the last known state instead of flashing either way.
 */
export function useIsAuthenticated(initialSnapshot?: UserSnapshot | null): boolean {
  const pathname = usePathname();
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(initialSnapshot));

  useEffect(() => {
    let cancelled = false;
    const refresh = (force = false) => {
      fetchMeState(force).then((result) => {
        if (cancelled) return;
        if (result.status === "user") setIsAuthenticated(true);
        else if (result.status === "guest") setIsAuthenticated(false);
      });
    };
    const refreshForced = () => refresh(true);
    refresh();
    window.addEventListener(AUTH_CHANGED_EVENT, refreshForced);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGED_EVENT, refreshForced);
    };
  }, [pathname]);

  return isAuthenticated;
}
