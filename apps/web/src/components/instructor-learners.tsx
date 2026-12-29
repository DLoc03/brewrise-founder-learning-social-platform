"use client";

/**
 * Tất cả học viên (Bước 4): the former Learners section table,
 * extracted so Lớp học can host it as a tab. Search + course / class
 * / state filters keep their old behaviour; a slow-learner toggle
 * (backend-computed is_slow + reasons) supports the overview link.
 */
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { formatInstructorDateTime } from "@/lib/instructor-datetime";
import { slowReasonKey } from "@/lib/instructor-todo";
import { fetchCourseLearners, type CourseLearnersPayload } from "@/lib/learning";
import { Toast } from "./feedback";
import { SearchIcon } from "./icons";
import { instructorCard } from "./instructor-assignments";
import { CompletionPreservedNote } from "./progress-note";
import { Select } from "./ui";

export function SlowLearnerBadge({ reasons }: { reasons?: string[] }) {
  const t = useTranslations("learning");
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="rounded-full bg-amber-brand/20 px-2.5 py-1 text-xs font-bold text-amber-800">
        {t("slowBadge")}
      </span>
      {(reasons ?? []).map((reason) => (
        <span key={reason} className="text-xs font-medium text-amber-800">
          {t(slowReasonKey(reason as "overdue_assignment" | "inactive_low_progress"))}
        </span>
      ))}
    </span>
  );
}

export function InstructorAllLearners({
  initialCourseId = "",
  initialCohortId = "",
  initialSlowOnly = false,
  onCourseChange,
}: {
  initialCourseId?: string;
  initialCohortId?: string;
  initialSlowOnly?: boolean;
  onCourseChange?: (courseId: string) => void;
}) {
  const t = useTranslations("learning");
  const locale = useLocale();
  const [data, setData] = useState<CourseLearnersPayload | null>(null);
  const [error, setError] = useState(false);
  const [courseId, setCourseId] = useState(initialCourseId);
  const [cohortId, setCohortId] = useState(initialCohortId);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [slowOnly, setSlowOnly] = useState(initialSlowOnly);
  const [toast, setToast] = useState<{ title: string; message: string } | null>(null);

  const load = useCallback(async () => {
    setError(false);
    try {
      setData(
        await fetchCourseLearners({
          search: search.trim() || undefined,
          courseId: courseId || undefined,
          cohortId: cohortId || undefined,
          status: status || undefined,
        }),
      );
    } catch {
      setError(true);
      setToast({ title: t("toastLearnersLoadFailedTitle"), message: t("toastLearnersLoadFailedMessage") });
    }
  }, [search, courseId, cohortId, status, t]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  function toggleSlowOnly() {
    const next = !slowOnly;
    setSlowOnly(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("filter", "slow");
    else url.searchParams.delete("filter");
    window.history.replaceState(null, "", url);
  }

  const learners = (data?.learners ?? []).filter((learner) => !slowOnly || learner.is_slow);
  const slowCount = data?.counts.slow ?? (data?.learners ?? []).filter((learner) => learner.is_slow).length;

  return (
    <section aria-label={t("classesTabAllLearners")}>
      {toast ? <Toast title={toast.title} message={toast.message} tone="error" onClose={() => setToast(null)} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-52 flex-1 sm:max-w-72">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchLearner")}
            aria-label={t("searchLearner")}
            className="min-h-11 w-full rounded-full border border-navy/15 bg-white py-2.5 pl-10 pr-4 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2"
          />
        </label>
        <Select
          value={courseId}
          ariaLabel={t("learnersSelectCourse")}
          onChange={(value) => {
            setCourseId(value);
            setCohortId("");
            onCourseChange?.(value);
          }}
          options={[
            { value: "", label: t("learnersAllCourses") },
            ...(data?.courses ?? []).map((course) => ({ value: String(course.id), label: course.title })),
          ]}
        />
        <Select
          value={cohortId}
          ariaLabel={t("colCohort")}
          onChange={setCohortId}
          options={[
            { value: "", label: t("learnersAllCohorts") },
            ...(data?.courses ?? [])
              .filter((course) => !courseId || String(course.id) === courseId)
              .flatMap((course) =>
                course.cohorts.map((cohort) => ({
                  value: String(cohort.id),
                  label: courseId ? cohort.name : `${cohort.name} · ${course.title}`,
                })),
              ),
          ]}
        />
        <Select
          value={status}
          ariaLabel={t("filterStatus")}
          onChange={setStatus}
          options={[
            { value: "", label: t("learnersAllStates") },
            { value: "active", label: t("learnersActive") },
            { value: "completed", label: t("filterCompleted") },
          ]}
        />
        <button
          type="button"
          aria-pressed={slowOnly}
          onClick={toggleSlowOnly}
          className={`min-h-11 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${
            slowOnly
              ? "bg-amber-brand/30 text-amber-900"
              : "bg-white text-navy hover:bg-mist"
          }`}
        >
          {t("learnersSlowOnly")}
          {data ? <span className="ml-2 rounded-full bg-mist px-2 py-0.5 text-[11px] font-bold text-ink/60">{slowCount}</span> : null}
        </button>
      </div>

      {error ? (
        <div className={`${instructorCard} mt-5 px-5 py-6 text-center`}>
          <p className="text-sm font-medium text-ink/70">{t("learnersLoadError")}</p>
          <button type="button" onClick={load} className="mt-3 min-h-11 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            {t("retry")}
          </button>
        </div>
      ) : data === null ? (
        <div className="mt-5 space-y-2" aria-busy="true">
          {[0, 1, 2].map((index) => (
            <div key={index} className={`${instructorCard} h-14 animate-pulse`} />
          ))}
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: t("learnersTotalCount"), value: data.counts.total },
              { label: t("learnersActive"), value: data.counts.active },
              { label: t("learnersCompletedCount"), value: data.counts.completed },
              { label: t("todoSlowTitle"), value: slowCount },
            ].map((stat) => (
              <div key={stat.label} className={`${instructorCard} p-5`}>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold text-ink">{stat.value}</p>
              </div>
            ))}
          </div>
          {learners.length === 0 ? (
            <p className={`${instructorCard} mt-5 px-5 py-6 text-center text-sm font-medium text-ink/65`}>
              {t("learnersEmpty")}
            </p>
          ) : (
            <div className={`${instructorCard} mt-5 overflow-x-auto p-2`}>
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wide text-ink/45">
                    <th className="px-3 py-2 font-semibold">{t("colLearner")}</th>
                    <th className="px-3 py-2 font-semibold">{t("colCourse")}</th>
                    <th className="px-3 py-2 font-semibold">{t("colCohort")}</th>
                    <th className="px-3 py-2 font-semibold">{t("filterStatus")}</th>
                    <th className="px-3 py-2 font-semibold">{t("colProgress")}</th>
                  </tr>
                </thead>
                <tbody>
                  {learners.map((learner) => (
                    <tr key={learner.enrollment_id} className="border-t border-navy/5">
                      <td className="px-3 py-3">
                        <span className="block font-semibold text-ink">{learner.user.name}</span>
                        <span className="block text-xs text-ink/50">{learner.user.email}</span>
                        {learner.is_slow ? (
                          <span className="mt-1.5 block">
                            <SlowLearnerBadge reasons={learner.slow_reasons} />
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-ink/75">{learner.course.title ?? "—"}</td>
                      <td className="px-3 py-3 text-ink/75">{learner.cohort.name}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            learner.enrollment_status === "completed"
                              ? "bg-teal-brand/10 text-teal-brand"
                              : "bg-navy/10 text-navy"
                          }`}
                        >
                          {learner.enrollment_status === "completed" ? t("filterCompleted") : t("learnersActive")}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="font-bold text-ink">
                          {learner.completion_preserved ? t("completionPreservedTitle") : `${learner.progress_percent}%`}
                        </span>
                        <CompletionPreservedNote
                          progress={{
                            percent: learner.progress_percent,
                            completed: learner.completed,
                            completion_preserved: learner.completion_preserved,
                            new_required_count: learner.new_required_count,
                            current_percent: learner.current_percent,
                          }}
                        />
                        <span className="block text-xs text-ink/50">
                          {t("learnersProgressDetail", {
                            lessonsDone: learner.lessons_completed,
                            lessonsTotal: learner.lessons_total,
                            assignmentsDone: learner.assignments_approved,
                            assignmentsTotal: learner.assignments_total,
                          })}
                        </span>
                        {learner.last_activity_at ? (
                          <span className="block text-xs text-ink/50">
                            {t("learnersLastActivity", {
                              date: formatInstructorDateTime(learner.last_activity_at, locale) ?? "—",
                            })}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
