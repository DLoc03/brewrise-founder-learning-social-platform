"use client";

/**
 * Lớp học (Bước 4): class cards (name, course, learners, average
 * progress, pending reviews) plus a Tất cả học viên tab hosting the
 * former Learners table. `?course=` (from course detail) pre-filters,
 * `?tab=learners` (legacy learners link / overview slow link) opens
 * the learners tab. Organization admins read view-only.
 */
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchInstructorClasses, type InstructorClassesPayload } from "@/lib/learning";
import { Toast } from "./feedback";
import { ArrowRightIcon, BookIcon, SearchIcon, UsersIcon } from "./icons";
import { instructorCard } from "./instructor-assignments";
import { InstructorAllLearners } from "./instructor-learners";
import { Select } from "./ui";

type Tab = "classes" | "learners";

function initialTab(): Tab {
  if (typeof window === "undefined") return "classes";
  return new URLSearchParams(window.location.search).get("tab") === "learners" ? "learners" : "classes";
}

export function InstructorClasses() {
  const t = useTranslations("learning");
  const [tab, setTab] = useState<Tab>(initialTab);
  const [data, setData] = useState<InstructorClassesPayload | null>(null);
  const [error, setError] = useState(false);
  const [courseId, setCourseId] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("course") ?? "",
  );
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<{ title: string; message: string } | null>(null);
  // Read on each render so toggling inside the learners tab (which
  // writes ?filter=slow) is honoured when the tab remounts.
  const slowOnly =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("filter") === "slow";

  const load = useCallback(async () => {
    setError(false);
    try {
      setData(
        await fetchInstructorClasses({
          courseId: courseId || undefined,
          search: search.trim() || undefined,
        }),
      );
    } catch {
      setError(true);
      setToast({ title: t("classesLoadError"), message: t("toastLearnersLoadFailedMessage") });
    }
  }, [courseId, search, t]);

  useEffect(() => {
    if (tab !== "classes") return;
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [tab, load]);

  // Tab + course live on the URL so Back from a class restores them.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === "learners") url.searchParams.set("tab", "learners");
    else url.searchParams.delete("tab");
    if (courseId) url.searchParams.set("course", courseId);
    else url.searchParams.delete("course");
    window.history.replaceState(null, "", url);
  }, [tab, courseId]);

  const courseOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const course of data?.courses ?? []) map.set(course.id, course.title);
    for (const item of data?.classes ?? []) {
      if (item.course.title) map.set(item.course.id, item.course.title);
    }
    if (courseId && !map.has(Number(courseId))) map.set(Number(courseId), courseId);
    return [...map.entries()].map(([id, title]) => ({ value: String(id), label: title }));
  }, [data, courseId]);

  const canManage = data?.can_manage ?? true;

  return (
    <section aria-label={t("classesTitle")}>
      <h2 className="text-xl font-bold text-navy">{t("classesTitle")}</h2>
      <p className="mt-1 text-sm text-ink/60">{t("classesSubtitle")}</p>
      {!canManage ? (
        <p className="mt-2">
          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-navy shadow-[0_2px_16px_rgba(18,59,109,0.07)]">
            {t("workspaceViewOnly")}
          </span>
        </p>
      ) : null}
      {toast ? <Toast title={toast.title} message={toast.message} tone="error" onClose={() => setToast(null)} /> : null}

      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label={t("classesTitle")}>
        {(
          [
            ["classes", t("classesTabClasses")],
            ["learners", t("classesTabAllLearners")],
          ] as Array<[Tab, string]>
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`min-h-11 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${
              tab === value
                ? "bg-navy text-white"
                : "bg-white text-navy shadow-[0_2px_16px_rgba(18,59,109,0.07)] hover:bg-mist"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "learners" ? (
        <div className="mt-4">
          <InstructorAllLearners initialCourseId={courseId} initialSlowOnly={slowOnly} onCourseChange={setCourseId} />
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <label className="relative min-w-52 flex-1 sm:max-w-72">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("classesSearchPlaceholder")}
                aria-label={t("classesSearchPlaceholder")}
                className="min-h-11 w-full rounded-full bg-white py-2.5 pl-10 pr-4 text-sm text-ink shadow-[0_2px_16px_rgba(18,59,109,0.07)] outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2"
              />
            </label>
            <Select
              value={courseId}
              ariaLabel={t("filterCourse")}
              onChange={setCourseId}
              options={[{ value: "", label: t("learnersAllCourses") }, ...courseOptions]}
            />
          </div>

          {error ? (
            <div className={`${instructorCard} mt-5 px-5 py-6 text-center`}>
              <p className="text-sm font-medium text-ink/70">{t("classesLoadError")}</p>
              <button type="button" onClick={load} className="mt-3 min-h-11 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
                {t("retry")}
              </button>
            </div>
          ) : data === null ? (
            <div className="mt-5 grid gap-4 md:grid-cols-2" aria-busy="true">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className={`${instructorCard} min-h-36 animate-pulse p-5`} />
              ))}
            </div>
          ) : data.classes.length === 0 ? (
            <p className={`${instructorCard} mt-5 px-5 py-6 text-center text-sm font-medium text-ink/65`}>
              {t("classesEmpty")}
            </p>
          ) : (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {data.classes.map((item) => {
                const pending = item.pending_reviews_count ?? item.counts?.pending_reviews ?? null;
                const slow = item.slow_learners_count ?? item.counts?.slow_learners ?? 0;
                return (
                  <article key={item.id} className={`${instructorCard} p-5`}>
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
                      <BookIcon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.course.title ?? "—"}</span>
                    </p>
                    <h3 className="mt-2 text-lg font-bold text-ink">
                      <Link
                        href={`/me/instructor/classes/${item.id}`}
                        className="cursor-pointer underline-offset-4 hover:text-navy hover:underline"
                      >
                        {item.name}
                      </Link>
                    </h3>
                    <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink/60">
                      <span className="inline-flex items-center gap-1">
                        <UsersIcon className="h-4 w-4 shrink-0" />
                        {t("courseLearnersCount", { count: item.learners_count ?? item.counts?.learners ?? 0 })}
                      </span>
                      <span>{t("classAvgProgress", { percent: Math.round(item.average_progress_percent ?? 0) })}</span>
                    </p>
                    <div
                      className="mt-3 h-2 overflow-hidden rounded-full bg-mist"
                      role="progressbar"
                      aria-valuenow={Math.round(item.average_progress_percent ?? 0)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={t("classAvgProgress", { percent: Math.round(item.average_progress_percent ?? 0) })}
                    >
                      <div
                        className="h-full rounded-full bg-teal-brand"
                        style={{ width: `${Math.min(100, Math.max(0, item.average_progress_percent ?? 0))}%` }}
                      />
                    </div>
                    <p className="mt-3 flex flex-wrap gap-1.5">
                      {pending !== null && pending > 0 ? (
                        <span className="rounded-full bg-navy/10 px-2.5 py-1 text-xs font-bold text-navy">
                          {t("detailPendingCount", { count: pending })}
                        </span>
                      ) : null}
                      {slow > 0 ? (
                        <span className="rounded-full bg-amber-brand/20 px-2.5 py-1 text-xs font-bold text-amber-800">
                          {t("classSlowLearners", { count: slow })}
                        </span>
                      ) : null}
                    </p>
                    <Link
                      href={`/me/instructor/classes/${item.id}`}
                      className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
                    >
                      {t("classViewDetail")}
                      <ArrowRightIcon className="h-4 w-4" />
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
