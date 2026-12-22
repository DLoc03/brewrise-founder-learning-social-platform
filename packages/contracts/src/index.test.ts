import { describe, expect, it } from "vitest";
import { healthResponseSchema, trustLabelSchema } from "./index";

describe("contracts", () => {
  it("accepts the API health payload", () => {
    expect(healthResponseSchema.parse({ status: "ok", service: "brewrise-api", version: "0.0.0" }).status).toBe("ok");
  });
  it("keeps the four trust labels", () => {
    expect(trustLabelSchema.options).toHaveLength(4);
  });
});
