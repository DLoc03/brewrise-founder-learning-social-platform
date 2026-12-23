"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowLeftIcon, BookIcon, PlayIcon, SearchIcon } from "@/components/icons";
import { EnrollmentCard } from "@/components/learning-cards";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import { fetchMyLearning, type Enrollment } from "@/lib/learning";

type StatusFilter = "all" | "in_progress" | "completed";
type SortKey = "progress" | "title";

export default function MyCoursesPage() {
  const t = useTranslations("learning");
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [organization, setOrganization] = useState("all");
  const [sort, setSort] = useState<SortKey>("progress");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const me = await fetchMe();
      setUser(me);
      if (me) setEnrollments(await fetchMyLearning());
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

  if (!loaded) return <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6"><p className="text-ink/60">{t("loading")}</p></main>;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link href="/learning" className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy">
        <ArrowLeftIcon className="h-4 w-4" />
        {t("backToHub")}
      </Link>
      <h1 className="mt-3 flex items-center gap-3 text-3xl font-bold text-ink">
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
            <label className="flex min-w-56 flex-1 items-center gap-2 rounded-full bg-mist px-3.5 py-2.5 text-ink/50">
              <SearchIcon className="h-4 w-4 shrink-0" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchMyCoursesPlaceholder")} className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink/45" />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-ink/70">
              {t("filterStatus")}
              <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)} className="rounded-full bg-mist px-3 py-2.5 text-sm font-semibold text-navy outline-none">
                <option value="all">{t("filterAll")}</option>
                <option value="in_progress">{t("filterInProgress")}</option>
                <option value="completed">{t("filterCompleted")}</option>
              </select>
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
              {t("sortBy")}
              <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className="rounded-full bg-mist px-3 py-2.5 text-sm font-semibold text-navy outline-none">
                <option value="progress">{t("sortProgress")}</option>
                <option value="title">{t("sortTitle")}</option>
              </select>
            </label>
          </div>
          {visible.length === 0 ? (
            <p className="mt-6 rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{enrollments.length === 0 ? t("noCourses") : t("noResults")}</p>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((enrollment) => (
                <EnrollmentCard key={enrollment.id} enrollment={enrollment} />
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
