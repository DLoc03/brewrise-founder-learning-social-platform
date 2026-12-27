import { describe, expect, it } from "vitest";
import {
  assignmentDeadlineSummary,
  moveIdBy,
  movedIds,
  pendingReviews,
  submittedLearners,
  totalLearners,
} from "./instructor-assignment-row";
import type { InstructorAssignment } from "./learning";

function assignment(overrides: Partial<InstructorAssignment>): InstructorAssignment {
  return {
    id: 1,
    organization_id: 1,
    path_module_id: 1,
    title: "Bài tập",
    instructions: null,
    required: true,
    sort_order: 1,
    status: "published",
    due_at: null,
    late_policy: "allow_late",
    max_attempts: null,
    published_at: null,
    archived_at: null,
    module: { id: 1, title: "Chương 1", learning_path_id: 1, learning_path: { id: 1, title: "Khóa 1" } },
    submissions_count: 0,
    cohort_deadlines: [],
    cohorts: [],
    ...overrides,
  };
}

const now = new Date("2026-12-26T00:00:00.000Z");

describe("assignmentDeadlineSummary", () => {
  it("never reports no deadline when a class override exists without a default", () => {
    const summary = assignmentDeadlineSummary(
      assignment({
        cohorts: [
          { id: 1, name: "Lớp 01", override_due_at: "2027-01-10T13:00:00.000Z", applied_due_at: "2027-01-10T13:00:00.000Z" },
        ],
      }),
      now,
    );
    expect(summary.date).toBe("2027-01-10T13:00:00.000Z");
    expect(summary.className).toBe("Lớp 01");
    expect(summary.otherClasses).toBe(0);
  });

  it("shows the nearest upcoming deadline and collapses the rest into +n classes", () => {
    const summary = assignmentDeadlineSummary(
      assignment({
        due_at: "2027-02-01T13:00:00.000Z",
        cohorts: [
          { id: 1, name: "Lớp 01", override_due_at: "2027-01-10T13:00:00.000Z", applied_due_at: "2027-01-10T13:00:00.000Z" },
          { id: 2, name: "Lớp 02", override_due_at: null, applied_due_at: "2027-02-01T13:00:00.000Z" },
          { id: 3, name: "Lớp 03", override_due_at: "2027-01-20T13:00:00.000Z", applied_due_at: "2027-01-20T13:00:00.000Z" },
        ],
      }),
      now,
    );
    expect(summary.date).toBe("2027-01-10T13:00:00.000Z");
    expect(summary.className).toBe("Lớp 01");
    expect(summary.otherClasses).toBe(2);
  });

  it("shows a plain date when every class shares the default deadline", () => {
    const summary = assignmentDeadlineSummary(
      assignment({
        due_at: "2027-02-01T13:00:00.000Z",
        cohorts: [
          { id: 1, name: "Lớp 01", override_due_at: null, applied_due_at: "2027-02-01T13:00:00.000Z" },
          { id: 2, name: "Lớp 02", override_due_at: null, applied_due_at: "2027-02-01T13:00:00.000Z" },
        ],
      }),
      now,
    );
    expect(summary).toMatchObject({ date: "2027-02-01T13:00:00.000Z", className: null, otherClasses: 0 });
  });

  it("falls back to the most recent deadline when all have passed", () => {
    const summary = assignmentDeadlineSummary(
      assignment({
        cohorts: [
          { id: 1, name: "Lớp 01", override_due_at: "2026-12-01T13:00:00.000Z", applied_due_at: "2026-12-01T13:00:00.000Z" },
          { id: 2, name: "Lớp 02", override_due_at: "2026-12-20T13:00:00.000Z", applied_due_at: "2026-12-20T13:00:00.000Z" },
        ],
      }),
      now,
    );
    expect(summary.date).toBe("2026-12-20T13:00:00.000Z");
    expect(summary.otherClasses).toBe(1);
  });

  it("reports no deadline only when neither default nor any class has one", () => {
    const summary = assignmentDeadlineSummary(
      assignment({ cohorts: [{ id: 1, name: "Lớp 01", override_due_at: null, applied_due_at: null }] }),
      now,
    );
    expect(summary.date).toBeNull();
  });
});

describe("assignment row counts", () => {
  it("uses distinct-learner counts over raw submission counts", () => {
    const item = assignment({
      submissions_count: 9,
      learners_submitted_count: 4,
      learners_total: 12,
      pending_count: 3,
      pending_learners_count: 2,
    });
    expect(submittedLearners(item)).toBe(4);
    expect(totalLearners(item)).toBe(12);
    expect(pendingReviews(item)).toBe(3);
  });

  it("falls back to distinct pending learners for view-only admins", () => {
    const item = assignment({ pending_count: null, pending_learners_count: 2 });
    expect(pendingReviews(item)).toBe(2);
  });
});

describe("reorder helpers", () => {
  it("inserts on drag and steps on keyboard move", () => {
    expect(movedIds([1, 2, 3, 4], 1, 2)).toEqual([2, 3, 1, 4]);
    expect(moveIdBy([1, 2, 3], 2, -1)).toEqual([2, 1, 3]);
    expect(moveIdBy([1, 2, 3], 1, -1)).toEqual([1, 2, 3]);
    expect(moveIdBy([1, 2, 3], 3, 1)).toEqual([1, 2, 3]);
  });
});
