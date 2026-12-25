"use client";

import { ExploreShell } from "@/components/skeletons";
import { Toast } from "@/components/feedback";
import { readPageCache, writePageCache } from "@/lib/page-cache";

import { useTranslations } from "next-intl";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { SOURCE_TARGETS, parseSource } from "@/lib/navigation-context";
import { ArrowLeftIcon, CompassIcon, SearchIcon } from "@/components/icons";
import { PathCard, SectionHeader, useGateLabel } from "@/components/learning-cards";
import { Select, linkButton } from "@/components/ui";
import { SparkIcon } from "@/components/icons";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import { enroll, fetchMyLearning, fetchPaths, type LearningPath } from "@/lib/learning";

type SortKey = "title" | "modules";

function ExplorePaths() {
  const t = useTranslations("learning");
  const gateLabel = useGateLabel();
  const searchParams = useSearchParams();
  const source = parseSource(searchParams.get("from"));
  const backTarget = source ? SOURCE_TARGETS[source] : { href: "/learning", labelKey: "backToHub" };
  const cached = readPageCache<{ user: CurrentUser | null; paths: LearningPath[]; enrollmentByPath: Map<number, number> }>("learning-explore");
  const [user, setUser] = useState<CurrentUser | null>(cached?.user ?? null);
  const [paths, setPaths] = useState<LearningPath[]>(cached?.paths ?? []);
  const [enrollmentByPath, setEnrollmentByPath] = useState<Map<number, number>>(cached?.enrollmentByPath ?? new Map());
  const [query, setQuery] = useState("");
  const [organization, setOrganization] = useState(searchParams.get("org") ?? "all");
  const [gate, setGate] = useState(searchParams.get("gate") ?? "all");
  const [openOnly, setOpenOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("title");
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null>(null);
  const [loaded, setLoaded] = useState(Boolean(cached));

  const refresh = useCallback(async () => {
    const [me, publicPaths] = await Promise.all([fetchMe(), fetchPaths()]);
    setUser(me);
    setPaths(publicPaths);
    const byPath = me
      ? new Map((await fetchMyLearning()).map((item) => [item.cohort.learning_path.id, item.id]))
      : new Map<number, number>();
    setEnrollmentByPath(byPath);
    writePageCache("learning-explore", { user: me, paths: publicPaths, enrollmentByPath: byPath });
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

  const activeFilterCount = [query.trim() !== "", organization !== "all", gate !== "all", openOnly].filter(Boolean).length;
  const curated = paths.filter((path) => path.cohorts?.some((cohort) => cohort.status === "open")).slice(0, 3);
  function clearAll() {
    setQuery("");
    setOrganization("all");
    setGate("all");
    setOpenOnly(false);
  }

  async function handleEnroll(cohortId: number) {
    try {
      await enroll(cohortId);
      setToast({ title: t("toastEnrolledTitle"), message: t("enrolled"), tone: "success" });
      await refresh();
    } catch {
      setToast({ title: t("toastEnrollFailedTitle"), message: t("toastEnrollFailedMessage"), tone: "error" });
    }
  }

  if (!loaded) return <ExploreStaticShell />;

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <Link href={backTarget.href} className={linkButton}>
        <ArrowLeftIcon className="h-4 w-4" />
        {t(backTarget.labelKey)}
      </Link>
      <h1 className="mt-3 flex items-center gap-3 text-2xl font-bold text-ink sm:text-3xl">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white"><CompassIcon className="h-6 w-6" /></span>
        {t("explorePaths")}
      </h1>
      <p className="mt-2 text-sm text-ink/60">{t("exploreSubtitle")}</p>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      <section className="mt-8">
        <SectionHeader icon={<SparkIcon className="h-5 w-5 text-navy" />} title={t("curatedTitle")} />
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {curated.map((path) => (
            <PathCard key={path.id} path={path} enrolled={enrollmentByPath.has(path.id)} enrollmentId={enrollmentByPath.get(path.id)} canEnroll={Boolean(user)} onEnroll={handleEnroll} source={source ?? undefined} />
          ))}
        </div>
      </section>

      <section className="mt-10">
        <SectionHeader icon={<CompassIcon className="h-5 w-5 text-navy" />} title={t("catalogueTitle")} />
        <p className="mt-1 text-sm text-ink/60">{t("resultsCount", { count: visible.length })}{activeFilterCount > 0 ? ` · ${t("activeFilters", { count: activeFilterCount })}` : ""}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[1.75rem] bg-white p-4">
        <label className="flex min-w-0 sm:min-w-56 flex-1 items-center gap-2 rounded-full border border-navy/15 bg-white px-3.5 py-2.5 text-ink/50">
          <SearchIcon className="h-4 w-4 shrink-0" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchPathsPlaceholder")} className="w-full border-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink/45" />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
          {t("organization")}
          <Select ariaLabel={t("organization")} value={organization} onChange={setOrganization} options={[{ value: "all", label: t("filterAll"), count: paths.length }, ...organizations.map((item) => ({ value: String(item.id), label: item.name, count: paths.filter((path) => path.organization.id === item.id).length }))]} />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
          {t("attainableGate")}
          <Select ariaLabel={t("attainableGate")} value={gate} onChange={setGate} options={[{ value: "all", label: t("filterAll"), count: paths.length }, ...gates.map((item) => ({ value: item, label: gateLabel(item), count: paths.filter((path) => path.attainable_gate === item).length }))]} />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
          {t("sortBy")}
          <Select ariaLabel={t("sortBy")} value={sort} onChange={(v) => setSort(v as SortKey)} options={[{ value: "title", label: t("sortTitle") }, { value: "modules", label: t("sortModules") }]} />
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-ink/70">
          <input type="checkbox" checked={openOnly} onChange={(event) => setOpenOnly(event.target.checked)} className="h-4 w-4 accent-[#123B6D]" />
          {t("openCohortsOnly")}
        </label>
        {activeFilterCount > 0 ? (
          <button type="button" onClick={clearAll} className={linkButton}>{t("clearAll")}</button>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <p className="mt-6 rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("noResults")}</p>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((path) => (
            <PathCard key={path.id} path={path} enrolled={enrollmentByPath.has(path.id)} enrollmentId={enrollmentByPath.get(path.id)} canEnroll={Boolean(user)} onEnroll={handleEnroll} source={source ?? undefined} />
          ))}
        </div>
      )}
      </section>
    </main>
  );
}

/** Static first frame shared by the Suspense fallback and data load. */
function ExploreStaticShell() {
  const t = useTranslations("learning");
  return (
    <ExploreShell
      icon={<CompassIcon className="h-6 w-6" />}
      copy={{
        backLabel: t("backToHub"),
        title: t("explorePaths"),
        subtitle: t("exploreSubtitle"),
        curatedTitle: t("curatedTitle"),
        catalogueTitle: t("catalogueTitle"),
        searchPlaceholder: t("searchPathsPlaceholder"),
        filterLabels: [t("organization"), t("attainableGate"), t("sortBy"), t("openCohortsOnly")],
      }}
    />
  );
}

export default function ExplorePathsPage() {
  return (
    <Suspense fallback={<ExploreStaticShell />}>
      <ExplorePaths />
    </Suspense>
  );
}
