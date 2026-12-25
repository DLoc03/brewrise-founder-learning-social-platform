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
  const needle = query.trim().toLowerCase();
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
        <QuickSearch
          className="ml-auto hidden w-56 shrink-0 lg:block xl:w-72"
          items={[
            ...availableGroups.flatMap((group) =>
              group.items
                .filter((item) => item.href)
                .map((item) => ({ label: item.label, desc: item.desc, href: item.href as string, icon: <item.Icon className="h-5 w-5" /> })),
            ),
            ...(isAuthenticated
              ? [{ label: t("createProject"), desc: t("createProjectDesc"), href: "/projects", icon: <PlusIcon className="h-5 w-5" /> }]
              : []),
          ]}
        />
        <div ref={menuRef} className="relative ml-auto hidden shrink-0 md:block lg:ml-0">
          <button type="button" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)} className="grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-mist text-navy" aria-label={t("menu")}>
            <span className="grid grid-cols-3 gap-0.5" aria-hidden>
              {Array.from({ length: 9 }).map((_, i) => (
                <span key={i} className="h-1 w-1 rounded-full bg-current" />
              ))}
            </span>
          </button>
          {menuOpen ? (
          <div className={`fixed inset-x-3 top-[4rem] grid max-h-[calc(100dvh-5.5rem)] gap-5 overflow-y-auto rounded-[1.75rem] bg-white p-4 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:max-h-none sm:w-[min(44rem,calc(100vw-2rem))] sm:overflow-visible sm:p-5 ${isAuthenticated ? "md:grid-cols-[1fr_15rem]" : "md:w-[min(28rem,calc(100vw-2rem))]"}`}>
            <div>
              <label className="flex items-center gap-2 rounded-full bg-mist px-3.5 py-2.5 text-ink/50">
                <SearchIcon className="h-4 w-4 shrink-0" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("menuSearchPlaceholder")}
                  className="w-full border-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink/45"
                />
              </label>
              <div className="scroll-area mt-2 max-h-[70vh] overflow-y-auto pr-1">
                {visible.map((group) => (
                  <div key={group.title} className="mt-2">
                    <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-ink/45">{group.title}</p>
                    {group.items.map((item) => {
                      const body = (
                        <>
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-mist text-navy">
                            <item.Icon className="h-5 w-5" />
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                              {item.label}
                              {!item.href ? <span className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-semibold text-ink/55">{t("comingSoon")}</span> : null}
                            </span>
                            <span className="mt-0.5 block text-xs leading-5 text-ink/60">{item.desc}</span>
                          </span>
                        </>
                      );
                      return item.href ? (
                        <Link key={item.label} href={item.href} onClick={() => setMenuOpen(false)} className="flex items-start gap-3 rounded-2xl px-2 py-2.5 hover:bg-mist">
                          {body}
                        </Link>
                      ) : (
                        <div key={item.label} className="flex items-start gap-3 rounded-2xl px-2 py-2.5 opacity-80">
                          {body}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            {isAuthenticated ? (
            <div className="rounded-3xl bg-mist p-4">
              <p className="px-1 text-xs font-semibold uppercase tracking-wide text-navy">{t("create")}</p>
              <Link href="/projects" onClick={() => setMenuOpen(false)} className="mt-2 flex items-start gap-2.5 rounded-2xl bg-mist p-3 hover:bg-navy/5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-white">
                  <PlusIcon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{t("createProject")}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-ink/60">{t("createProjectDesc")}</span>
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
