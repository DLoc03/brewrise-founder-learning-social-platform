"use client";

import type { ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";
import type { UserSnapshot } from "@/lib/auth";
import { Header } from "./header";
import { MobileAppBar } from "./mobile-app-bar";

/**
 * Layout layers: the public outer layout (guest showcase, public
 * profile, terms, auth) and the private signed-in layout (social and
 * learning surfaces) share this platform chrome (header + mobile app
 * bar) with identity state adapting to the session. Brewrise Space
 * routes (/me...) are the third layer — a separate role workspace with
 * its own sidebar/topbar shell (space-shell.tsx) — and must never show
 * the shared platform header. No single layout wraps every page.
 */
export function PlatformChrome({
  initialSnapshot = null,
  sessionHint = false,
  children,
}: {
  initialSnapshot?: UserSnapshot | null;
  sessionHint?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const inSpace = pathname === "/me" || pathname.startsWith("/me/");
  if (inSpace) return <>{children}</>;
  return (
    <>
      <Header initialSnapshot={initialSnapshot} sessionHint={sessionHint} />
      <div className="pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">{children}</div>
      <MobileAppBar initialSnapshot={initialSnapshot} />
    </>
  );
}
