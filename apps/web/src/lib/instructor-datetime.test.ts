import { describe, expect, it } from "vitest";
import { formatInstructorDateTime, fromInstructorLocalInput, toInstructorLocalInput } from "./instructor-datetime";

describe("instructor datetime", () => {
  it("formats VI as dd/MM/yyyy HH:mm 24h", () => {
    const iso = fromInstructorLocalInput("2027-01-09T09:03");
    expect(formatInstructorDateTime(iso, "vi")).toBe("09/01/2027 09:03");
  });
  it("round-trips 13:00 through save and reload", () => {
    const iso = fromInstructorLocalInput("2026-12-25T13:00");
    expect(toInstructorLocalInput(iso)).toBe("2026-12-25T13:00");
    expect(formatInstructorDateTime(iso, "vi")).toBe("25/12/2026 13:00");
  });
  it("handles empty and invalid values", () => {
    expect(formatInstructorDateTime(null, "vi")).toBeNull();
    expect(fromInstructorLocalInput("")).toBeNull();
    expect(toInstructorLocalInput(undefined)).toBe("");
  });
});
