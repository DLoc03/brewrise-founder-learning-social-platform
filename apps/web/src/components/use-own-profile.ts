"use client";

import { useEffect, useState } from "react";
import {
  AUTH_CHANGED_EVENT,
  fetchMeState,
  readUserSnapshot,
  type UserSnapshot,
} from "@/lib/auth";
import { ownProfileHref } from "@/lib/profile";

/**
 * Own public-profile href for nav surfaces (header mega menu, mobile
 * sheet): /profile/{own id} as soon as the id is known — from the
 * server-rendered snapshot on first paint, then /auth/me revalidates
 * behind it — and /me as the fallback while unknown or signed out.
 * fetchMeState dedupes with the account menu, so this adds no request.
 */
export function useOwnProfileHref(initialSnapshot?: UserSnapshot | null): string {
  const [userId, setUserId] = useState<number | null>(initialSnapshot?.id ?? null);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      const snapshot = readUserSnapshot();
      if (snapshot?.id) setUserId(snapshot.id);
      fetchMeState()
        .then((result) => {
          if (cancelled) return;
          if (result.status === "user") setUserId(result.user.id);
          else if (result.status === "guest") setUserId(null);
          // Error: keep the last-known id; never bounce a known profile
          // link back to /me on a transient failure.
        })
        .catch(() => undefined);
    };
    refresh();
    window.addEventListener(AUTH_CHANGED_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGED_EVENT, refresh);
    };
  }, []);

  return ownProfileHref(userId);
}
