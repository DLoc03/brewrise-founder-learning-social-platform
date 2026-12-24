import { describe, expect, it } from "vitest";
import { isProfileOwner, isTrustLabel, normalizeProfile, ownProfileHref } from "./profile";

describe("normalizeProfile", () => {
  it("unwraps { data } and keeps the full contract shape", () => {
    const profile = normalizeProfile({
      data: {
        id: 7,
        name: "Alex Nguyen",
        headline: "Founder",
        introduction: "Building evidence.",
        visibility: "public",
        roles: [
          { role: "learner", status: "active", verification_status: "verified", current_gate: "building" },
        ],
        organizations: [{ id: 1, name: "Org", slug: "org", membership_role: "learner" }],
        projects: [{ id: 2, name: "Cafe Queue", stage: "founder_ready", visibility: "public" }],
        badges: [
          {
            id: 3,
            code: "foundation",
            title: "Foundation",
            description: "Path completed",
            trust_label: "system_recorded",
            awarded_at: "2026-12-20T00:00:00Z",
            evidence: {
              id: 4,
              title: "Path completion",
              kind: "learning_path_completed",
              trust_label: "system_recorded",
              confirmed_by: null,
            },
          },
        ],
        credentials: [
          { id: 5, title: "PM Certificate", issuer: "Coursera", trust_label: "self_declared", issued_on: "2026-01-15" },
        ],
        journey: [
          { id: 6, kind: "badge", title: "Foundation badge", occurred_at: "2026-12-20", trust_label: "system_recorded" },
        ],
        is_owner: true,
        can_edit: true,
      },
    });
    expect(profile?.id).toBe(7);
    expect(profile?.badges[0]?.evidence?.title).toBe("Path completion");
    expect(profile?.credentials[0]?.issuer).toBe("Coursera");
    expect(profile?.is_owner).toBe(true);
  });

  it("degrades gracefully on partial or malformed payloads", () => {
    const profile = normalizeProfile({
      data: {
        id: 7,
        name: "Alex",
        roles: "nope",
        badges: [{ id: "x", title: "Broken" }, { id: 1, title: "Kept", evidence: { id: 2 } }],
        journey: null,
      },
    });
    expect(profile?.roles).toEqual([]);
    expect(profile?.organizations).toEqual([]);
    expect(profile?.badges).toHaveLength(1);
    expect(profile?.badges[0]?.evidence).toBeNull();
    expect(profile?.headline).toBeNull();
    expect(profile?.can_edit).toBe(false);
  });

  it("rejects payloads that cannot be a profile", () => {
    expect(normalizeProfile(null)).toBeNull();
    expect(normalizeProfile({ data: { name: "No id" } })).toBeNull();
    expect(normalizeProfile({ data: { id: 1 } })).toBeNull();
  });
});

describe("ownProfileHref", () => {
  it("links to the public profile when the id is known, else /me", () => {
    expect(ownProfileHref(42)).toBe("/profile/42");
    expect(ownProfileHref(null)).toBe("/me");
    expect(ownProfileHref(undefined)).toBe("/me");
    expect(ownProfileHref(0)).toBe("/me");
  });
});

describe("isTrustLabel", () => {
  it("accepts only the four provenance labels", () => {
    expect(isTrustLabel("self_declared")).toBe(true);
    expect(isTrustLabel("system_recorded")).toBe(true);
    expect(isTrustLabel("verified")).toBe(false);
    expect(isTrustLabel(null)).toBe(false);
  });
});

describe("isProfileOwner", () => {
  it("matches only the exact owner id, across number/string shapes", () => {
    expect(isProfileOwner(7, 7)).toBe(true);
    expect(isProfileOwner("7", 7)).toBe(true);
    expect(isProfileOwner(7, "7")).toBe(true);
    expect(isProfileOwner(8, 7)).toBe(false);
    expect(isProfileOwner(null, 7)).toBe(false);
    expect(isProfileOwner(undefined, 7)).toBe(false);
    expect(isProfileOwner(0, 0)).toBe(false);
    expect(isProfileOwner("nope", 7)).toBe(false);
  });

  it("normalizes a guest preview payload without full sections", () => {
    const profile = normalizeProfile({
      data: { id: 7, name: "Alex", headline: "Founder", access: "preview", primary_role: "learner",
        introduction: null, roles: [], organizations: [], projects: [], badges: [], credentials: [], journey: [],
        is_owner: false, can_edit: false },
    });
    expect(profile?.access).toBe("preview");
    expect(profile?.primary_role).toBe("learner");
    expect(profile?.badges).toEqual([]);
    expect(profile?.can_edit).toBe(false);
  });
});
