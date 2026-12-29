import { describe, expect, it } from "vitest";
import {
  gradingModeOf, passingScoreOf, rubricOf, rubricSum, suggestedDecision,
} from "./learning";

describe("A3 grading config helpers", () => {
  it("defaults older payloads to pass_fail with passing score 50", () => {
    expect(gradingModeOf(null)).toBe("pass_fail");
    expect(gradingModeOf({})).toBe("pass_fail");
    expect(gradingModeOf({ grading_mode: "score" })).toBe("score");
    expect(passingScoreOf({})).toBe(50);
    expect(passingScoreOf({ passing_score: 60 })).toBe(60);
    expect(passingScoreOf({ passing_score: 140 })).toBe(50);
  });
  it("score preselects the decision at the passing threshold", () => {
    expect(suggestedDecision(50, 50)).toBe("approved");
    expect(suggestedDecision(49, 50)).toBe("revision_requested");
    expect(suggestedDecision(100, 50)).toBe("approved");
    expect(suggestedDecision(0, 50)).toBe("revision_requested");
  });
  it("rubric criteria are filtered and must sum to 100", () => {
    const rubric = rubricOf({ rubric: [
      { title: "Content", max_score: 40 },
      { title: "Evidence", max_score: 35 },
      { title: "Delivery", max_score: 25 },
    ] });
    expect(rubricSum(rubric)).toBe(100);
    expect(rubricOf({ rubric: null })).toEqual([]);
    expect(rubricOf({})).toEqual([]);
  });
});
