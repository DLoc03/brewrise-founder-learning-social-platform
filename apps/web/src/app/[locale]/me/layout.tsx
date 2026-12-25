import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { SpaceShell } from "@/components/space-shell";
import { USER_SNAPSHOT_COOKIE, parseUserSnapshot } from "@/lib/auth";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(locale, "me");
}

/**
 * Protected layer: Brewrise Space role spaces (/me/{role}) use the
 * single-sidebar workspace shell; the switcher (/me/switch...) is
 * standalone. Neither shows the shared platform header
 * (PlatformChrome hides it for all /me routes).
 */
export default async function Layout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const initialSnapshot = parseUserSnapshot(cookieStore.get(USER_SNAPSHOT_COOKIE)?.value);
  const sessionHint = cookieStore.has("XSRF-TOKEN");
  return (
    <SpaceShell initialSnapshot={initialSnapshot} sessionHint={sessionHint}>
      {children}
    </SpaceShell>
  );
}
