import type { InstructorDeadlineRow, SlowReason, Submission } from "./learning";

/**
 * Pure derivations for the instructor overview todo (Bước 6) and the
 * grading queue read-only rules (Bước 5). Slow-learner criteria are
 * computed by the backend; the frontend only displays the reason:
 * not completed AND (overdue required published assignment not
 * approved OR enrolled >= 14 days with progress < 50% and no
 * lesson/submission activity in 14 days).
 */

export const DUE_SOON_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deadlines due within `days` from `now` (inclusive). The todo API
 * returns upcoming deadlines for 14 days; the overview shows 7.
 * Already-overdue rows are not "due soon".
 */
export function dueWithinDays<T extends { applied_due_at: string }>(
  rows: T[],
  days: number = DUE_SOON_DAYS,
  now: Date = new Date(),
): T[] {
  const start = now.getTime();
  const end = start + days * DAY_MS;
  return rows
    .filter((row) => {
      const at = new Date(row.applied_due_at).getTime();
      return !Number.isNaN(at) && at >= start && at <= end;
    })
    .sort((a, b) => a.applied_due_at.localeCompare(b.applied_due_at));
}

export function isDueWithinDays(iso: string | null | undefined, days: number = DUE_SOON_DAYS, now: Date = new Date()): boolean {
  if (!iso) return false;
  const at = new Date(iso).getTime();
  return !Number.isNaN(at) && at >= now.getTime() && at <= now.getTime() + days * DAY_MS;
}

/** i18n key suffix under learning.slowReason.* for a backend reason. */
export function slowReasonKey(reason: SlowReason): string {
  return reason === "overdue_assignment" ? "slowReason.overdueAssignment" : "slowReason.inactiveLowProgress";
}

/**
 * A submission can be graded only while it is still pending and the
 * viewer may grade it (organization admins and instructors who do
 * not teach the class get can_grade=false). Graded rows open
 * read-only ("Xem lại") with no grading buttons.
 */
export function canGradeSubmission(
  submission: Pick<Submission, "status" | "can_grade">,
  queueCanManage?: boolean,
): boolean {
  if (submission.status !== "pending" && submission.status !== "submitted") return false;
  if (submission.can_grade === false) return false;
  if (queueCanManage === false) return false;
  return true;
}

/**
 * A3 re-grading: a graded submission may be graded again (new review,
 * mandatory reason, history kept) by a viewer who may grade this class.
 * Organization admins (can_grade=false) stay view-only.
 */
export function canRegradeSubmission(
  submission: Pick<Submission, "status" | "can_grade">,
  queueCanManage?: boolean,
): boolean {
  if (!isGradedSubmission(submission)) return false;
  if (submission.can_grade === false) return false;
  if (queueCanManage === false) return false;
  return true;
}

export function isGradedSubmission(submission: Pick<Submission, "status">): boolean {
  return submission.status === "approved" || submission.status === "revision_requested";
}

/** Deadline row label helpers shared by overview and class detail. */
export function deadlineNotApproved(row: InstructorDeadlineRow): number {
  return row.learners_not_approved ?? Math.max(0, row.learners_total - row.learners_approved);
}
