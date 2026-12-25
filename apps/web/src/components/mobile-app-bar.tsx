"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { BookIcon, CompassIcon, DashboardIcon, LayersIcon, RocketIcon, UserIcon, UsersIcon } from "./icons";
import { useDismiss } from "./ui";
import { LanguageSwitcher } from "./language-switcher";
import type { UserSnapshot } from "@/lib/auth";
import { useOwnProfileHref } from "./use-own-profile";
import { useIsAuthenticated } from "./use-authenticated";

/**
 * Mobile app bar: fixed bottom navigation on small screens, app-style.
 * Five touch targets (Brewrise, Learning, Projects, Manage, Menu) with
 * safe-area padding; the Menu opens a sheet with secondary destinations.
 * Hidden from the md breakpoint up, where the header nav takes over.
 */
export function MobileAppBar({ initialSnapshot = null }: { initialSnapshot?: UserSnapshot | null }) {
  const t = useTranslations("nav");
  const profileHref = useOwnProfileHref(initialSnapshot);
  const pathname = usePathname();
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useDismiss(sheetOpen, () => setSheetOpen(false));
  const isAuthenticated = useIsAuthenticated(initialSnapshot);

  const items = [
    { label: t("showcase"), href: "/", Icon: CompassIcon, active: pathname === "/" },
    { label: t("learning"), href: "/learning", Icon: BookIcon, active: pathname.startsWith("/learning") },
    { label: t("projectsShort"), href: "/projects", Icon: RocketIcon, active: pathname.startsWith("/projects") },
    isAuthenticated
      ? { label: t("manage"), href: "/me", Icon: DashboardIcon, active: pathname === "/me" || pathname.startsWith("/me/") }
      : { label: t("login"), href: "/login", Icon: UserIcon, active: pathname === "/login" },
  ];
  const sheetItems = [
    ...(isAuthenticated
      ? [{ label: t("myCourses"), desc: t("myCoursesDesc"), href: "/learning/my", Icon: LayersIcon }]
      : []),
    { label: t("explorePaths"), desc: t("explorePathsDesc"), href: "/learning/explore", Icon: CompassIcon },
    ...(isAuthenticated
      ? [
          { label: t("profile"), desc: t("profileDesc"), href: profileHref, Icon: UserIcon },
          { label: t("switchRole"), desc: t("switchRoleDesc"), href: "/me/switch", Icon: UsersIcon },
        ]
      : []),
  ];

  return (
    <div ref={sheetRef} className="md:hidden">
      {sheetOpen ? (
        <div className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 rounded-[1.75rem] bg-white p-3 shadow-xl shadow-navy/15">
          <p className="px-2 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-ink/45">{t("menu")}</p>
          {sheetItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => setSheetOpen(false)}
              className="flex min-h-12 items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-mist"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-mist text-navy">
                <item.Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{item.label}</span>
                <span className="block truncate text-xs text-ink/60">{item.desc}</span>
              </span>
            </Link>
          ))}
          <div className="mt-2 rounded-2xl bg-mist/70">
            <LanguageSwitcher />
          </div>
        </div>
      ) : null}
      <nav
        aria-label={t("menu")}
        className="fixed inset-x-0 bottom-0 z-30 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[11px] font-semibold ${
                item.active ? "text-navy" : "text-ink/55"
              }`}
            >
              <span className={`grid h-7 w-12 place-items-center rounded-full ${item.active ? "bg-navy/10" : ""}`}>
                <item.Icon className="h-5 w-5" />
              </span>
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          ))}
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen((v) => !v)}
            className={`flex min-h-14 cursor-pointer flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold ${
              sheetOpen ? "text-navy" : "text-ink/55"
            }`}
          >
            <span className={`grid h-7 w-12 place-items-center rounded-full ${sheetOpen ? "bg-navy/10" : ""}`}>
              <span className="grid grid-cols-3 gap-0.5" aria-hidden>
                {Array.from({ length: 9 }).map((_, i) => (
                  <span key={i} className="h-1 w-1 rounded-full bg-current" />
                ))}
              </span>
            </span>
            {t("menu")}
          </button>
        </div>
      </nav>
    </div>
  );
}
