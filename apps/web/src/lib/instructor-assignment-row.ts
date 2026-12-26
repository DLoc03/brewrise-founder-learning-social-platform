import type { InstructorAssignment } from "./learning";

/**
 * Compact assignment-row derivations (Bước 2). The deadline shown is
 * the real applied deadline per class: a class override always wins
 * over the assignment default, so a row never reads "no deadline"
 * while any class has one.
 */
export type ClassDeadline = { className: string; date: string | null; override: boolean };

export type AssignmentDeadlineSummary = {
  /** Applied deadline to display, or null when no class has one. */
  date: string | null;
  /** Class name to prefix when the shown deadline is that class's override. */
  className: string | null;
  /** Classes whose applied deadline differs from the shown one. */
  otherClasses: number;
  entries: ClassDeadline[];
};

export function classDeadlines(assignment: InstructorAssignment): ClassDeadline[] {
  return (assignment.cohorts ?? []).map((cohort) => {
    const overrideRow = (assignment.cohort_deadlines ?? []).find((item) => item.cohort_id === cohort.id);
    const override = cohort.override_due_at ?? overrideRow?.due_at ?? null;
    return {
      className: cohort.name,
      date: cohort.applied_due_at ?? override ?? assignment.due_at ?? null,
      override: override !== null,
    };
  });
}

export function assignmentDeadlineSummary(
  assignment: InstructorAssignment,
  now: Date = new Date(),
): AssignmentDeadlineSummary {
  const entries = classDeadlines(assignment);
  if (entries.length === 0) {
    return { date: assignment.due_at ?? null, className: null, otherClasses: 0, entries };
  }
  const dated = entries.filter((entry): entry is ClassDeadline & { date: string } => entry.date !== null);
  if (dated.length === 0) return { date: null, className: null, otherClasses: 0, entries };

  const distinct = new Set(dated.map((entry) => entry.date));
  if (distinct.size === 1 && dated.length === entries.length) {
    const only = entries.length === 1 && entries[0].override ? entries[0] : null;
    return { date: dated[0].date, className: only?.className ?? null, otherClasses: 0, entries };
  }

  // Nearest upcoming deadline; when every deadline has passed, the
  // most recent one. The rest collapse into "+n lớp".
  const sorted = [...dated].sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = sorted.find((entry) => new Date(entry.date).getTime() >= now.getTime());
  const picked = upcoming ?? sorted[sorted.length - 1];
  return {
    date: picked.date,
    className: picked.override ? picked.className : null,
    otherClasses: entries.filter((entry) => entry.date !== picked.date).length,
    entries,
  };
}

/** Distinct learners who submitted (x) out of distinct learners (y). */
export function submittedLearners(assignment: InstructorAssignment): number {
  return assignment.learners_submitted_count ?? assignment.counts?.learners_submitted ?? assignment.submissions_count ?? 0;
}

export function totalLearners(assignment: InstructorAssignment): number {
  return assignment.learners_total ?? assignment.counts?.learners_total ?? 0;
}

/**
 * Pending reviews: gradeable scope for instructors; organization
 * admins (pending_count null) fall back to the distinct-learner count.
 */
export function pendingReviews(assignment: InstructorAssignment): number {
  return (
    assignment.pending_count ??
    assignment.counts?.pending ??
    assignment.pending_learners_count ??
    assignment.counts?.pending_learners ??
    0
  );
}

/** Drag-drop insert: move `fromId` to `toIndex`, keeping the rest in order. */
export function movedIds(ids: number[], fromId: number, toIndex: number): number[] {
  const next = [...ids];
  const from = next.indexOf(fromId);
  if (from < 0 || from === toIndex || toIndex < 0 || toIndex >= next.length) return ids;
  next.splice(from, 1);
  next.splice(toIndex, 0, fromId);
  return next;
}

/** Keyboard move up/down by one position; no-op at either end. */
export function moveIdBy(ids: number[], id: number, direction: -1 | 1): number[] {
  const from = ids.indexOf(id);
  if (from < 0) return ids;
  return movedIds(ids, id, from + direction);
}
