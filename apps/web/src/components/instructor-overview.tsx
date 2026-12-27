"use client";

/**
 * Tổng quan (Bước 6): todo first, no stat wall. Pending grading,
 * deadlines due within 7 days (the todo API returns 14; filtered
 * here), and slow learners with the backend reason. Each block
 * links to its filtered page. One primary action on the screen:
 * Chấm bài ngay. Organization admins read the same todo view-only.
 */
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCallback, useEffect, useState } from "react";
import { formatInstructorDateTime } from "@/lib/instructor-datetime";
import { deadlineNotApproved, dueWithinDays } from "@/lib/instructor-todo";
import { fetchInstructorTodo, type InstructorTodo } from "@/lib/learning";
import { Toast } from "./feedback";
import { ArrowRightIcon, ClockIcon, GraduationIcon, UsersIcon } from "./icons";
import { instructorCard } from "./instructor-assignments";
import { SlowLearnerBadge } from "./instructor-learners";

const PREVIEW = 5;

export function InstructorOverview({ basePath }: { basePath: string }) {
  const t = useTranslations("learning");
  const locale = useLocale();
  const [todo, setTodo] = useState<InstructorTodo | null>(null);
  const [error, setError] = useState(false);
  const [toast, setToast] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      setTodo(await fetchInstructorTodo());
    } catch {
      setError(true);
      setToast(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className={`${instructorCard} p-6 text-center`}>
        {toast ? (
          <Toast
            title={t("workspaceLoadFailedTitle")}
            message={t("workspaceLoadFailedMessage")}
            tone="error"
            onClose={() => setToast(false)}
          />
        ) : null}
        <p className="text-sm font-medium text-ink/70">{t("overviewLoadError")}</p>
        <button type="button" onClick={load} className="mt-3 min-h-11 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
          {t("retry")}
        </button>
      </div>
    );
  }

  if (todo === null) {
    return (
      <div className="grid gap-4 xl:grid-cols-3" aria-busy="true">
        {[0, 1, 2].map((index) => (
          <div key={index} className={`${instructorCard} min-h-56 animate-pulse p-5`} />
        ))}
      </div>
    );
  }

  const pending = todo.pending_reviews ?? [];
  const dueSoon = dueWithinDays(todo.upcoming_deadlines ?? []);
  const slow = todo.slow_learners ?? [];
  const pendingCount = todo.counts?.pending_reviews ?? pending.length;
  const slowCount = todo.counts?.slow_learners ?? slow.length;
  const allClear = pendingCount === 0 && dueSoon.length === 0 && slowCount === 0;

  const queueHref = `${basePath}?section=queue`;
  const dueSoonHref = `${basePath}?section=assignments&filter=due-soon`;
  const slowHref = "/me/instructor/classes?tab=learners&filter=slow";

  return (
    <div>
      <h2 className="text-xl font-bold text-navy">{t("workspaceTabOverview")}</h2>
      <p className="mt-1 text-sm text-ink/60">{t("overviewSubtitle")}</p>
      {allClear ? (
        <p className={`${instructorCard} mt-4 px-5 py-6 text-center text-sm font-medium text-ink/65`}>
          {t("overviewEmpty")}
        </p>
      ) : null}

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-3">
        {/* Pending grading */}
        <section className={`${instructorCard} p-5`} aria-label={t("todoPendingTitle")}>
          <h3 className="flex items-center gap-2 text-base font-bold text-navy">
            <GraduationIcon className="h-5 w-5 shrink-0" />
            {t("todoPendingTitle")}
            <span className="ml-auto rounded-full bg-navy/10 px-2.5 py-0.5 text-xs font-bold text-navy">
              {pendingCount}
            </span>
          </h3>
          {pending.length === 0 ? (
            <p className="mt-3 text-sm text-ink/60">{t("todoPendingEmpty")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-navy/5">
              {pending.slice(0, PREVIEW).map((row) => (
                <li key={row.submission_id} className="py-2.5">
                  <Link
                    href={`${queueHref}&assignment=${row.assignment_id}`}
                    className="block cursor-pointer font-semibold text-ink underline-offset-4 hover:text-navy hover:underline"
                  >
                    {row.assignment_title ?? "—"}
                  </Link>
                  <p className="mt-0.5 text-xs text-ink/55">
                    {row.learner?.name ?? "—"}
                    {row.class?.name ? ` · ${row.class.name}` : ""}
                    {row.course?.title ? ` · ${row.course.title}` : ""}
                    {row.submitted_at
                      ? ` · ${formatInstructorDateTime(row.submitted_at, locale)}`
                      : ""}
                    {row.is_late ? (
                      <span className="ml-1.5 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                        {t("lateBadge")}
                      </span>
                    ) : null}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {pendingCount > 0 ? (
            <Link
              href={queueHref}
              className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy/90"
            >
              {t("todoGradeNow")}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          ) : null}
        </section>

        {/* Due within 7 days */}
        <section className={`${instructorCard} p-5`} aria-label={t("todoDueSoonTitle")}>
          <h3 className="flex items-center gap-2 text-base font-bold text-navy">
            <ClockIcon className="h-5 w-5 shrink-0" />
            {t("todoDueSoonTitle")}
            <span className="ml-auto rounded-full bg-navy/10 px-2.5 py-0.5 text-xs font-bold text-navy">
              {dueSoon.length}
            </span>
          </h3>
          {dueSoon.length === 0 ? (
            <p className="mt-3 text-sm text-ink/60">{t("todoDueSoonEmpty")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-navy/5">
              {dueSoon.slice(0, PREVIEW).map((row) => (
                <li key={`${row.assignment_id}-${row.class.id}`} className="py-2.5">
                  <Link
                    href={`/me/instructor/assignments/${row.assignment_id}?tab=submissions&from=${encodeURIComponent("section=assignments&filter=due-soon")}`}
                    className="block cursor-pointer font-semibold text-ink underline-offset-4 hover:text-navy hover:underline"
                  >
                    {row.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-ink/55">
                    <Link
                      href={`/me/instructor/classes/${row.class.id}?tab=assignments`}
                      className="cursor-pointer font-semibold text-navy underline-offset-4 hover:underline"
                    >
                      {row.class.name}
                    </Link>
                    {row.course?.title ? ` · ${row.course.title}` : ""}
                    {` · ${t("dueLabel")}: ${formatInstructorDateTime(row.applied_due_at, locale)}`}
                    {` · ${t("todoNotApproved", { count: deadlineNotApproved(row) })}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {dueSoon.length > 0 ? (
            <Link
              href={dueSoonHref}
              className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
            >
              {t("viewAll")}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          ) : null}
        </section>

        {/* Slow learners */}
        <section className={`${instructorCard} p-5`} aria-label={t("todoSlowTitle")}>
          <h3 className="flex items-center gap-2 text-base font-bold text-navy">
            <UsersIcon className="h-5 w-5 shrink-0" />
            {t("todoSlowTitle")}
            <span className="ml-auto rounded-full bg-amber-brand/20 px-2.5 py-0.5 text-xs font-bold text-amber-800">
              {slowCount}
            </span>
          </h3>
          {slow.length === 0 ? (
            <p className="mt-3 text-sm text-ink/60">{t("todoSlowEmpty")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-navy/5">
              {slow.slice(0, PREVIEW).map((learner) => (
                <li key={learner.enrollment_id} className="py-2.5">
                  <p className="font-semibold text-ink">
                    {learner.user.name}
                    <span className="ml-2 text-xs font-bold text-ink/55">{learner.progress_percent}%</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink/55">
                    <Link
                      href={`/me/instructor/classes/${learner.class?.id ?? learner.cohort.id}`}
                      className="cursor-pointer font-semibold text-navy underline-offset-4 hover:underline"
                    >
                      {learner.class?.name ?? learner.cohort.name}
                    </Link>
                    {learner.course.title ? ` · ${learner.course.title}` : ""}
                  </p>
                  <p className="mt-1.5">
                    <SlowLearnerBadge reasons={learner.slow_reasons} />
                  </p>
                  {(learner.overdue_assignments ?? []).length > 0 ? (
                    <p className="mt-1 text-xs text-amber-800">
                      {t("slowOverdueAssignments", {
                        titles: learner.overdue_assignments.map((row) => row.title).join(" · "),
                      })}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {slowCount > 0 ? (
            <Link
              href={slowHref}
              className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
            >
              {t("viewAll")}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          ) : null}
        </section>
      </div>
    </div>
  );
}
