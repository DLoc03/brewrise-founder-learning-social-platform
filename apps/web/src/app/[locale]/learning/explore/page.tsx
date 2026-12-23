"use client";

import { useTranslations } from "next-intl";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { ArrowLeftIcon, CompassIcon, SearchIcon } from "@/components/icons";
import { PathCard } from "@/components/learning-cards";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import { enroll, fetchMyLearning, fetchPaths, type LearningPath } from "@/lib/learning";

type SortKey = "title" | "modules";

function ExplorePaths() {
  const t = useTranslations("learning");
  const searchParams = useSearchParams();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [enrolledPathIds, setEnrolledPathIds] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  const [organization, setOrganization] = useState(searchParams.get("org") ?? "all");
  const [gate, setGate] = useState(searchParams.get("gate") ?? "all");
  const [openOnly, setOpenOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("title");
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    const [me, publicPaths] = await Promise.all([fetchMe(), fetchPaths()]);
    setUser(me);
    setPaths(publicPaths);
    if (me) {
      const mine = await fetchMyLearning();
      setEnrolledPathIds(new Set(mine.map((item) => item.cohort.learning_path.id)));
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    refresh().catch(() => setLoaded(true));
  }, [refresh]);

  const organizations = [...new Map(paths.map((path) => [path.organization.id, path.organization])).values()];
  const gates = [...new Set(paths.map((path) => path.attainable_gate).filter(Boolean))] as string[];
  const needle = query.trim().toLowerCase();
  const visible = paths
    .filter((path) => {
      if (organization !== "all" && String(path.organization.id) !== organization) return false;
      if (gate !== "all" && path.attainable_gate !== gate) return false;
      if (openOnly && !path.cohorts?.some((cohort) => cohort.status === "open")) return false;
      return !needle || `${path.title} ${path.summary ?? ""} ${path.organization.name}`.toLowerCase().includes(needle);
    })
    .sort((a, b) =>
      sort === "modules"
        ? (b.modules_count ?? b.modules?.length ?? 0) - (a.modules_count ?? a.modules?.length ?? 0)
        : a.title.localeCompare(b.title),
    );

  async function handleEnroll(cohortId: number) {
    try {
      await enroll(cohortId);
      setMessage(t("enrolled"));
      await refresh();
    } catch {
      setMessage(t("error"));
    }
  }

  if (!loaded) return <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6"><p className="text-ink/60">{t("loading")}</p></main>;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link href="/learning" className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy">
        <ArrowLeftIcon className="h-4 w-4" />
        {t("backToHub")}
      </Link>
      <h1 className="mt-3 flex items-center gap-3 text-3xl font-bold text-ink">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white"><CompassIcon className="h-6 w-6" /></span>
        {t("explorePaths")}
      </h1>
      <p className="mt-2 text-sm text-ink/60">{t("exploreSubtitle")}</p>
      {message ? <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm font-medium text-teal-brand">{message}</p> : null}

      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-[1.75rem] bg-white p-4">
        <label className="flex min-w-56 flex-1 items-center gap-2 rounded-full bg-mist px-3.5 py-2.5 text-ink/50">
          <SearchIcon className="h-4 w-4 shrink-0" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchPathsPlaceholder")} className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink/45" />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
          {t("organization")}
          <select value={organization} onChange={(event) => setOrganization(event.target.value)} className="rounded-full bg-mist px-3 py-2.5 text-sm font-semibold text-navy outline-none">
            <option value="all">{t("filterAll")}</option>
            {organizations.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
          {t("attainableGate")}
          <select value={gate} onChange={(event) => setGate(event.target.value)} className="rounded-full bg-mist px-3 py-2.5 text-sm font-semibold text-navy outline-none">
            <option value="all">{t("filterAll")}</option>
            {gates.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
          {t("sortBy")}
          <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className="rounded-full bg-mist px-3 py-2.5 text-sm font-semibold text-navy outline-none">
            <option value="title">{t("sortTitle")}</option>
            <option value="modules">{t("sortModules")}</option>
          </select>
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-ink/70">
          <input type="checkbox" checked={openOnly} onChange={(event) => setOpenOnly(event.target.checked)} className="h-4 w-4 accent-[#123B6D]" />
          {t("openCohortsOnly")}
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="mt-6 rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("noResults")}</p>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((path) => (
            <PathCard key={path.id} path={path} enrolled={enrolledPathIds.has(path.id)} canEnroll={Boolean(user)} onEnroll={handleEnroll} />
          ))}
        </div>
      )}
    </main>
  );
}

export default function ExplorePathsPage() {
  return (
    <Suspense>
      <ExplorePaths />
    </Suspense>
  );
}
