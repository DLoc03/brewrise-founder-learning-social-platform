"use client";

import { MyCoursesShell } from "@/components/skeletons";
import { readPageCache, writePageCache } from "@/lib/page-cache";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { SOURCE_TARGETS, useNavigationSource } from "@/lib/navigation-context";
import { ArrowLeftIcon, BookIcon, PlayIcon, SearchIcon } from "@/components/icons";
import { EnrollmentCard } from "@/components/learning-cards";
import { Select } from "@/components/ui";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import { fetchMyLearning, type Enrollment } from "@/lib/learning";

type StatusFilter = "all" | "in_progress" | "completed";
type SortKey = "progress" | "title";

export default function MyCoursesPage() {
  const t = useTranslations("learning");
  const source = useNavigationSource();
  const backTarget = source ? SOURCE_TARGETS[source] : { href: "/learning", labelKey: "backToHub" };
  const cached = readPageCache<{ user: CurrentUser | null; enrollments: Enrollment[] }>("learning-my");
  const [user, setUser] = useState<CurrentUser | null>(cached?.user ?? null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>(cached?.enrollments ?? []);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [organization, setOrganization] = useState("all");
  const [sort, setSort] = useState<SortKey>("progress");
  const [loaded, setLoaded] = useState(Boolean(cached));

  useEffect(() => {
    (async () => {
      const me = await fetchMe();
      setUser(me);
      const mine = me ? await fetchMyLearning() : [];
      setEnrollments(mine);
      writePageCache("learning-my", { user: me, enrollments: mine });
      setLoaded(true);
    })().catch(() => setLoaded(true));
  }, []);

  const organizations = [
    ...new Map(enrollments.map((item) => [item.cohort.learning_path.organization.id, item.cohort.learning_path.organization])).values(),
  ];
  const needle = query.trim().toLowerCase();
  const visible = enrollments
    .filter((item) => {
      const path = item.cohort.learning_path;
      if (status === "completed" && !item.progress.completed) return false;
      if (status === "in_progress" && item.progress.completed) return false;
      if (organization !== "all" && String(path.organization.id) !== organization) return false;
      return !needle || `${path.title} ${item.cohort.name} ${path.organization.name}`.toLowerCase().includes(needle);
    })
    .sort((a, b) =>
      sort === "title"
        ? a.cohort.learning_path.title.localeCompare(b.cohort.learning_path.title)
        : b.progress.percent - a.progress.percent,
    );

  if (!loaded) {
    return (
      <MyCoursesShell
        icon={<BookIcon className="h-6 w-6" />}
        copy={{
          backLabel: t(backTarget.labelKey),
          title: t("myCourses"),
          subtitle: t("myCoursesSubtitle"),
          searchPlaceholder: t("searchMyCoursesPlaceholder"),
          filterLabels: [t("filterStatus"), t("organization"), t("sortBy")],
        }}
      />
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <Link href={backTarget.href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy">
        <ArrowLeftIcon className="h-4 w-4" />
        {t(backTarget.labelKey)}
      </Link>
      <h1 className="mt-3 flex items-center gap-3 text-2xl font-bold text-ink sm:text-3xl">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white"><BookIcon className="h-6 w-6" /></span>
        {t("myCourses")} ({enrollments.length})
      </h1>
      <p className="mt-2 text-sm text-ink/60">{t("myCoursesSubtitle")}</p>

      {!user ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <p className="text-sm text-ink/70">{t("loginPrompt")}</p>
          <Link href="/login" className="mt-4 inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            <PlayIcon className="h-4 w-4" />
            {t("login")}
          </Link>
        </section>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-[1.75rem] bg-white p-4">
            <label className="flex min-w-0 sm:min-w-56 flex-1 items-center gap-2 rounded-full border border-navy/15 bg-white px-3.5 py-2.5 text-ink/50">
              <SearchIcon className="h-4 w-4 shrink-0" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchMyCoursesPlaceholder")} className="w-full border-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink/45" />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
              {t("filterStatus")}
              <Select ariaLabel={t("filterStatus")} value={status} onChange={(v) => setStatus(v as StatusFilter)} options={[{ value: "all", label: t("filterAll") }, { value: "in_progress", label: t("filterInProgress") }, { value: "completed", label: t("filterCompleted") }]} />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
              {t("organization")}
              <Select ariaLabel={t("organization")} value={organization} onChange={setOrganization} options={[{ value: "all", label: t("filterAll") }, ...organizations.map((item) => ({ value: String(item.id), label: item.name }))]} />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
              {t("sortBy")}
              <Select ariaLabel={t("sortBy")} value={sort} onChange={(v) => setSort(v as SortKey)} options={[{ value: "progress", label: t("sortProgress") }, { value: "title", label: t("sortTitle") }]} />
            </label>
          </div>
          {visible.length === 0 ? (
            <p className="mt-6 rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{enrollments.length === 0 ? t("noCourses") : t("noResults")}</p>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((enrollment) => (
                <EnrollmentCard key={enrollment.id} enrollment={enrollment} source={source ?? undefined} />
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
