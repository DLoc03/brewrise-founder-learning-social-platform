import { describe, expect, it } from "vitest";
import type { CurrentUser } from "./auth";
import { directEntry, needsOrganizationPicker, roleGroups } from "./role-groups";

function user(memberships: CurrentUser["organization_memberships"]): CurrentUser {
  return {
    id: 1, name: "A", email: "a@test", locale: "en",
    role_profiles: [{ id: 1, role: "instructor", verification_status: "verified", current_gate: null }],
    organization_memberships: memberships,
    is_platform_admin: false,
    acting_context: { type: "personal" },
  };
}
const membership = (id: number, name: string) => ({
  id, organization_id: id, membership_role: "instructor",
  organization: { id, name, slug: name.toLowerCase() },
});

describe("roleGroups", () => {
  it("groups organizations under one role row", () => {
    const groups = roleGroups(user([membership(1, "One"), membership(2, "Two")]));
    const instructor = groups.find((g) => g.role === "instructor")!;
    expect(instructor.organizations).toHaveLength(2);
    expect(needsOrganizationPicker(instructor)).toBe(true);
    expect(directEntry(instructor)).toBeNull();
  });
  it("single organization switches directly", () => {
    const groups = roleGroups(user([membership(1, "One")]));
    const instructor = groups.find((g) => g.role === "instructor")!;
    expect(needsOrganizationPicker(instructor)).toBe(false);
    expect(directEntry(instructor)?.context).toEqual({ type: "role", role: "instructor" });
  });
});
