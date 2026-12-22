import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import vi from "../../messages/vi.json";

const keys = (value: Record<string, unknown>, prefix = ""): string[] =>
  Object.entries(value).flatMap(([key, child]) =>
    child && typeof child === "object" ? keys(child as Record<string, unknown>, `${prefix}${key}.`) : [`${prefix}${key}`],
  );

describe("messages", () => {
  it("keeps EN and VI keys in parity", () => {
    expect(keys(vi).sort()).toEqual(keys(en).sort());
  });
});
