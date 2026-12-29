import { describe, expect, it } from "vitest";
import { canGradeSubmission, canRegradeSubmission, dueWithinDays, isDueWithinDays, isGradedSubmission } from "./instructor-todo";
import { teachingSectionFromPathSearch, teachingSectionHref } from "./space-sections";

const now = new Date("2026-12-26T10:00:00.000Z");
const row = (iso: string) => ({ applied_due_at: iso });

describe("dueWithinDays (overview: 7 days from the 14-day todo list)", () => {
  it("keeps deadlines inside the next 7 days, sorted, boundary inclusive", () => {
    const rows = [
      row("2027-01-09T10:00:00.000Z"), // +14d: in todo, not in overview
      row("2027-01-02T10:00:00.000Z"), // exactly +7d
      row("2026-12-27T10:00:00.000Z"), // +1d
      row("2026-12-26T09:00:00.000Z"), // already overdue
      row("not-a-date"),
    ];
    expect(dueWithinDays(rows, 7, now).map((item) => item.applied_due_at)).toEqual([
      "2026-12-27T10:00:00.000Z",
      "2027-01-02T10:00:00.000Z",
    ]);
    expect(isDueWithinDays("2027-01-02T10:00:01.000Z", 7, now)).toBe(false);
    expect(isDueWithinDays(null, 7, now)).toBe(false);
  });
});

describe("queue read-only rules", () => {
  it("graded submissions open read-only but may be re-graded with a reason (A3)", () => {
    expect(canGradeSubmission({ status: "approved", can_grade: true })).toBe(false);
    expect(canGradeSubmission({ status: "revision_requested", can_grade: true })).toBe(false);
    expect(isGradedSubmission({ status: "approved" })).toBe(true);
    expect(canRegradeSubmission({ status: "approved", can_grade: true })).toBe(true);
    expect(canRegradeSubmission({ status: "revision_requested", can_grade: true })).toBe(true);
    expect(canRegradeSubmission({ status: "approved", can_grade: false })).toBe(false);
    expect(canRegradeSubmission({ status: "approved" }, false)).toBe(false);
    expect(canRegradeSubmission({ status: "submitted", can_grade: true })).toBe(false);
  });
  it("pending is gradeable only when can_grade allows it (org-admin view-only)", () => {
    expect(canGradeSubmission({ status: "submitted", can_grade: true })).toBe(true);
    expect(canGradeSubmission({ status: "submitted", can_grade: false })).toBe(false);
    expect(canGradeSubmission({ status: "submitted" }, false)).toBe(false);
  });
});

describe("teaching section mapping", () => {
  it("maps new routes and the legacy learners section to classes", () => {
    expect(teachingSectionFromPathSearch("/me/instructor/classes", "")).toBe("classes");
    expect(teachingSectionFromPathSearch("/me/instructor/classes/7", "")).toBe("classes");
    expect(teachingSectionFromPathSearch("/me/instructor/courses/3", "")).toBe("courses");
    expect(teachingSectionFromPathSearch("/me/instructor/assignments/9", "")).toBe("assignments");
    expect(teachingSectionFromPathSearch("/me/instructor", "?section=learners")).toBe("classes");
    expect(teachingSectionFromPathSearch("/me/instructor", "?section=queue")).toBe("queue");
    expect(teachingSectionFromPathSearch("/me/instructor", "")).toBe("overview");
    expect(teachingSectionFromPathSearch("/me/instructor", "?section=bogus")).toBe("overview");
  });
  it("classes always routes; other sections swap in place only on the workspace page", () => {
    expect(teachingSectionHref("classes", "/me/instructor")).toBe("/me/instructor/classes");
    expect(teachingSectionHref("queue", "/me/instructor")).toBeNull();
    expect(teachingSectionHref("queue", "/me/instructor/classes/7")).toBe("/me/instructor?section=queue");
    expect(teachingSectionHref("overview", "/me/instructor/courses/3")).toBe("/me/instructor");
    expect(teachingSectionHref("assignments", "/me/organization_admin")).toBeNull();
  });
});
