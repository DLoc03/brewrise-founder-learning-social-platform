"use client";

/**
 * Khóa học list from the courses read model (not derived from
 * assignments, so a course with no assignment still shows). Cards
 * link to the course detail (Bước 3) and its classes (Bước 4).
 * Organization admins read view-only.
 */
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCallback, useEffect, useState } from "react";
import { fetchInstructorCourses, type InstructorCourse } from "@/lib/learning";
import { Toast } from "./feedback";
import { BookIcon, UsersIcon } from "./icons";
import { AssignmentStatusBadge, instructorCard } from "./instructor-assignments";

export function InstructorCourses({ organizationName }: { organizationName?: string }) {
  const t = useTranslations("learning");
  const [courses, setCourses] = useState<InstructorCourse[] | null>(null);
  const [error, setError] = useState(false);
  const [toast, setToast] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const data = await fetchInstructorCourses();
      setCourses(data.courses);
    } catch {
      setError(true);
      setToast(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section aria-label={t("workspaceTabCourses")}>
      <h2 className="text-xl font-bold text-navy">{t("workspaceTabCourses")}</h2>
      <p className="mt-1 text-sm text-ink/60">{t("coursesListSubtitle")}</p>
      {toast ? (
        <Toast
          title={t("coursesLoadError")}
          message={t("workspaceLoadFailedMessage")}
          tone="error"
          onClose={() => setToast(false)}
        />
      ) : null}

      {error ? (
        <div className={`${instructorCard} mt-5 px-5 py-6 text-center`}>
          <p className="text-sm font-medium text-ink/70">{t("coursesLoadError")}</p>
          <button type="button" onClick={load} className="mt-3 min-h-11 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            {t("retry")}
          </button>
        </div>
      ) : courses === null ? (
        <div className="mt-5 grid gap-4 md:grid-cols-2" aria-busy="true">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className={`${instructorCard} min-h-40 animate-pulse p-5`} />
          ))}
        </div>
      ) : courses.length === 0 ? (
        <p className={`${instructorCard} mt-5 px-5 py-6 text-center text-sm font-medium text-ink/65`}>
          {t("coursesEmpty")}
        </p>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {courses.map((course) => {
            const counts = course.counts;
            const pending = course.pending_reviews_count ?? counts?.pending_reviews ?? 0;
            const slow = course.slow_learners_count ?? counts?.slow_learners ?? 0;
            return (
              <article key={course.id} className={`${instructorCard} p-5`}>
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
                  <BookIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{organizationName ?? t("workspaceTabCourses")}</span>
                </p>
                <h3 className="mt-2 text-lg font-bold text-ink">
                  <Link
                    href={`/me/instructor/courses/${course.id}`}
                    className="cursor-pointer underline-offset-4 hover:text-navy hover:underline"
                  >
                    {course.title}
                  </Link>
                </h3>
                {course.summary ? <p className="mt-1 line-clamp-2 text-sm text-ink/60">{course.summary}</p> : null}
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink/60">
                  <span>{t("courseChaptersCount", { count: counts?.modules ?? course.modules_count ?? 0 })}</span>
                  <span>{t("courseLessonsCount", { count: counts?.lessons ?? course.lessons_count ?? 0 })}</span>
                  <span>{t("courseAssignmentsCount", { count: counts?.assignments ?? course.assignments_count ?? 0 })}</span>
                  <span>{t("courseClassesCount", { count: counts?.classes ?? course.classes_count ?? 0 })}</span>
                  <span className="inline-flex items-center gap-1">
                    <UsersIcon className="h-4 w-4 shrink-0" />
                    {t("courseLearnersCount", { count: counts?.learners ?? course.learners_count ?? 0 })}
                  </span>
                  <span>{t("classAvgProgress", { percent: Math.round(course.average_progress_percent ?? 0) })}</span>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {(["draft", "published", "archived"] as const).map((status) => (
                    <span key={status} className="inline-flex items-center gap-1.5">
                      <AssignmentStatusBadge status={status} />
                      <span className="text-xs font-semibold text-ink/55">
                        {status === "draft"
                          ? counts?.draft_assignments ?? 0
                          : status === "published"
                            ? counts?.published_assignments ?? 0
                            : counts?.archived_assignments ?? 0}
                      </span>
                    </span>
                  ))}
                  {pending > 0 ? (
                    <span className="rounded-full bg-navy/10 px-2.5 py-1 text-xs font-bold text-navy">
                      {t("detailPendingCount", { count: pending })}
                    </span>
                  ) : null}
                  {slow > 0 ? (
                    <span className="rounded-full bg-amber-brand/20 px-2.5 py-1 text-xs font-bold text-amber-800">
                      {t("classSlowLearners", { count: slow })}
                    </span>
                  ) : null}
                </div>
                <p className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href={`/me/instructor/courses/${course.id}`}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
                  >
                    {t("courseViewDetail")}
                  </Link>
                  <Link
                    href={`/me/instructor/classes?course=${course.id}`}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-navy underline-offset-4 hover:underline"
                  >
                    <UsersIcon className="h-4 w-4" />
                    {t("courseClassesCount", { count: counts?.classes ?? course.classes_count ?? 0 })}
                  </Link>
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
