import type { ActingContext, CurrentUser } from "./auth";
import type { RoleKey } from "../components/role-avatar";

const ROLE_KEYS: RoleKey[] = ["personal", "learner", "mentor", "instructor", "investor", "organization_admin", "platform_admin"];

function contextRoleKey(context: ActingContext): RoleKey {
  if (context.type === "platform") return "platform_admin";
  if (context.type === "role") return (ROLE_KEYS as string[]).includes(context.role) ? (context.role as RoleKey) : "personal";
  if (context.type === "organization") return membershipRoleKey(context.membership_role);
  return "personal";
}

function membershipRoleKey(membershipRole: string): RoleKey {
  if (membershipRole === "organization_admin") return "organization_admin";
  if (membershipRole === "instructor") return "instructor";
  if (membershipRole === "learner") return "learner";
  return "personal";
}

export type RoleEntry = { context: ActingContext; role: RoleKey; detail?: string };
export type RoleGroup = {
  role: RoleKey;
  main?: RoleEntry;
  organizations: RoleEntry[];
};

/**
 * Main roles only, one row per role. Organization memberships group under
 * their role; a role across several organizations opens the dedicated
 * organization picker instead of expanding stacked rows in a dropdown.
 */
export function roleGroups(user: CurrentUser): RoleGroup[] {
  const groups = new Map<RoleKey, RoleGroup>();
  const ensure = (role: RoleKey) => {
    if (!groups.has(role)) groups.set(role, { role, organizations: [] });
    return groups.get(role)!;
  };
  ensure("personal").main = { context: { type: "personal" }, role: "personal" };
  for (const profile of user.role_profiles ?? []) {
    const role = contextRoleKey({ type: "role", role: profile.role });
    ensure(role).main = { context: { type: "role", role: profile.role }, role };
  }
  for (const membership of user.organization_memberships ?? []) {
    const role = membershipRoleKey(membership.membership_role);
    ensure(role).organizations.push({
      context: {
        type: "organization",
        organization_id: membership.organization_id,
        membership_role: membership.membership_role,
      },
      role,
      detail: membership.organization.name,
    });
  }
  if (user.is_platform_admin) {
    ensure("platform_admin").main = { context: { type: "platform" }, role: "platform_admin" };
  }
  return [...groups.values()];
}

/** Multi-organization roles go to the picker page; everything else switches directly. */
export function needsOrganizationPicker(group: RoleGroup): boolean {
  return group.organizations.length > 1;
}

/**
 * The one destination for a multi-organization role click: straight to
 * the organization picker, never through the role dashboard (no context
 * switch happens until an organization is chosen there).
 */
export function organizationPickerHref(role: RoleKey): string {
  return `/me/switch/${role}`;
}

export function directEntry(group: RoleGroup): RoleEntry | null {
  if (needsOrganizationPicker(group)) return null;
  return group.main ?? group.organizations[0] ?? null;
}
