"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { AccountMenu } from "./account-menu";
import { QuickSearch } from "./quick-search";
import { useOwnProfileHref } from "./use-own-profile";
import type { UserSnapshot } from "@/lib/auth";
import { useIsAuthenticated } from "./use-authenticated";
import { useDismiss } from "./ui";
import { BookIcon, CompassIcon, DashboardIcon, LayersIcon, PlusIcon, RocketIcon, SearchIcon, ShieldIcon, UserIcon, UsersIcon } from "./icons";

export function Header({ initialSnapshot = null, sessionHint = false }: { initialSnapshot?: UserSnapshot | null; sessionHint?: boolean }) {
  const t = useTranslations("nav");
  const brand = useTranslations("brand");
  const [query, setQuery] = useState("");
  const isAuthenticated = useIsAuthenticated(initialSnapshot);
  // Hồ sơ = public profile; Không gian Brewrise (/me) is the separate
  // role-space workspace with its own shell, entered via /me.
  const profileHref = useOwnProfileHref(initialSnapshot);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useDismiss(menuOpen, () => setMenuOpen(false));
  type MenuItem = { label: string; desc: string; href: string | null; private?: boolean; Icon: (props: { className?: string }) => React.JSX.Element };
  const groups: Array<{ title: string; items: MenuItem[] }> = [
    {
      title: t("menuGroupLearn"),
      items: [
        { label: t("showcase"), desc: t("showcaseDesc"), href: "/", Icon: CompassIcon },
        { label: t("learning"), desc: t("learningDesc"), href: "/learning", Icon: BookIcon },
        { label: t("projects"), desc: t("projectsDesc"), href: "/projects", Icon: RocketIcon },
        { private: true, label: t("myCourses"), desc: t("myCoursesDesc"), href: "/learning/my", Icon: LayersIcon },
        { label: t("explorePaths"), desc: t("explorePathsDesc"), href: "/learning/explore", Icon: CompassIcon },
      ],
    },
    {
      title: t("menuGroupConnect"),
      items: [
        { private: true, label: t("connect"), desc: t("connectDesc"), href: null, Icon: UsersIcon },
        { private: true, label: t("profile"), desc: t("profileDesc"), href: profileHref, Icon: UserIcon },
        { private: true, label: t("dashboard"), desc: t("dashboardDesc"), href: "/me", Icon: DashboardIcon },
      ],
    },
  ];
  const availableGroups = groups
    .map((group) => ({ ...group, items: group.items.filter((item) => isAuthenticated || !item.private) }))
    .filter((group) => group.items.length > 0);
  // Quick menu search belongs to Private/Protected surfaces only:
  // guests on Public pages never see it (neither the header box nor
  // the mega menu's in-menu search), so no query can filter for them.
  const needle = isAuthenticated ? query.trim().toLowerCase() : "";
  const visible = availableGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => !needle || `${item.label} ${item.desc}`.toLowerCase().includes(needle)) }))
    .filter((group) => group.items.length > 0);
  const navItems = availableGroups[0].items.slice(0, 3);

  return (
    <header className="sticky top-0 z-20 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-6 md:h-16 md:gap-4">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label={brand("name")}>
          <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-navy font-heading text-base font-bold text-white sm:h-10 sm:w-10 sm:text-lg">
            Br
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-brand" />
          </span>
          <span className="hidden font-heading text-base font-bold text-ink min-[420px]:block md:text-lg">{brand("name")}</span>
        </Link>
        <nav className="hidden min-w-0 flex-1 items-center gap-1 md:flex">
          {navItems.map((item) =>
            item.href ? (
              <Link key={item.label} href={item.href} className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-ink/70 hover:bg-mist hover:text-navy">
                <item.Icon className="h-4 w-4" />
                {item.label}
              </Link>
            ) : (
              <span key={item.label} className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-ink/70">
                <item.Icon className="h-4 w-4" />
                {item.label}
              </span>
            ),
          )}
        </nav>
        {isAuthenticated ? (
          <QuickSearch
            className="ml-auto hidden w-56 shrink-0 lg:block xl:w-72"
            items={[
              ...availableGroups.flatMap((group) =>
                group.items
                  .filter((item) => item.href)
                  .map((item) => ({ label: item.label, desc: item.desc, href: item.href as string, icon: <item.Icon className="h-5 w-5" /> })),
              ),
              { label: t("createProject"), desc: t("createProjectDesc"), href: "/projects", icon: <PlusIcon className="h-5 w-5" /> },
            ]}
          />
        ) : null}
        <div ref={menuRef} className="relative ml-auto hidden shrink-0 md:block lg:ml-0">
          <button type="button" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)} className="grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-mist text-navy" aria-label={t("menu")}>
            <span className="grid grid-cols-3 gap-0.5" aria-hidden>
              {Array.from({ length: 9 }).map((_, i) => (
                <span key={i} className="h-1 w-1 rounded-full bg-current" />
              ))}
            </span>
          </button>
          {menuOpen ? (
          // Compact mega menu: sized to fit one screen without
          // scrolling (44px rows, one-line descriptions, clear
          // groups). The outer max-height + scroll is only a safety
          // net for very short viewports, with bottom padding so
          // the last item is never cut off.
          <div className={`scroll-area fixed inset-x-3 top-[4rem] grid max-h-[calc(100dvh-5rem)] gap-3 overflow-y-auto overscroll-contain rounded-3xl bg-white p-3.5 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[min(38rem,calc(100vw-2rem))] ${isAuthenticated ? "md:grid-cols-[minmax(0,1fr)_11.5rem]" : "md:w-[min(22rem,calc(100vw-2rem))]"}`}>
            <div className="min-w-0">
              {isAuthenticated ? (
                <label className="flex items-center gap-2 rounded-full bg-mist px-3 py-2 text-ink/50">
                  <SearchIcon className="h-4 w-4 shrink-0" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t("menuSearchPlaceholder")}
                    className="w-full border-0 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink/45"
                  />
                </label>
              ) : null}
              <div>
                {visible.length === 0 ? (
                  <p className="px-2 py-3 text-[13px] text-ink/60">{t("quickSearchEmpty")}</p>
                ) : null}
                {visible.map((group) => (
                  <div key={group.title}>
                    <p className="px-2 pb-0.5 pt-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink/45">{group.title}</p>
                    {group.items.map((item) => {
                      const body = (
                        <>
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-mist text-navy">
                            <item.Icon className="h-[18px] w-[18px]" />
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-2 text-[13px] font-semibold leading-5 text-ink">
                              {item.label}
                              {!item.href ? <span className="rounded-full bg-mist px-1.5 py-px text-[10px] font-semibold text-ink/55">{t("comingSoon")}</span> : null}
                            </span>
                            <span title={item.desc} className="block truncate text-[11px] leading-4 text-ink/60">{item.desc}</span>
                          </span>
                        </>
                      );
                      return item.href ? (
                        <Link key={item.label} href={item.href} onClick={() => setMenuOpen(false)} className="flex min-h-11 items-center gap-2.5 rounded-2xl px-2 py-1 hover:bg-mist">
                          {body}
                        </Link>
                      ) : (
                        <div key={item.label} className="flex min-h-11 items-center gap-2.5 rounded-2xl px-2 py-1 opacity-80">
                          {body}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            {isAuthenticated ? (
            <div className="rounded-2xl bg-mist p-3">
              <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-navy">{t("create")}</p>
              <Link href="/projects" onClick={() => setMenuOpen(false)} className="mt-1.5 flex items-start gap-2.5 rounded-2xl p-2 hover:bg-navy/5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-navy text-white">
                  <PlusIcon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold leading-5 text-ink">{t("createProject")}</span>
                  <span className="block text-[11px] leading-4 text-ink/60">{t("createProjectDesc")}</span>
                </span>
              </Link>
            </div>
            ) : null}
          </div>
          ) : null}
        </div>
        <AccountMenu initialSnapshot={initialSnapshot} sessionHint={sessionHint} />
      </div>
    </header>
  );
}
