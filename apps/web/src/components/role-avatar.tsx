import type { ActingContext, CurrentUser } from "@/lib/auth";
import {
  AwardIcon,
  BookIcon,
  BriefcaseIcon,
  BuildingIcon,
  ChartIcon,
  GraduationIcon,
  HandshakeIcon,
  ShieldIcon,
  UserIcon,
} from "./icons";

export type RoleKey =
  | "personal"
  | "learner"
  | "mentor"
  | "instructor"
  | "investor"
  | "organization_admin"
  | "platform_admin";

export const ROLE_KEYS: RoleKey[] = [
  "personal",
  "learner",
  "mentor",
  "instructor",
  "investor",
  "organization_admin",
  "platform_admin",
];

export function isRoleKey(value: string): value is RoleKey {
  return (ROLE_KEYS as string[]).includes(value);
}

/** Map any acting context / membership role onto a designed role identity. */
export function contextRoleKey(context: ActingContext): RoleKey {
  if (context.type === "platform") return "platform_admin";
  if (context.type === "role") return isRoleKey(context.role) ? context.role : "personal";
  if (context.type === "organization") {
    if (context.membership_role === "organization_admin") return "organization_admin";
    if (context.membership_role === "instructor") return "instructor";
    if (context.membership_role === "learner") return "learner";
    return "personal";
  }
  return "personal";
}

export function membershipRoleKey(membershipRole: string): RoleKey {
  if (membershipRole === "organization_admin") return "organization_admin";
  if (membershipRole === "instructor") return "instructor";
  if (membershipRole === "learner") return "learner";
  return "personal";
}

export function roleDashboardHref(role: RoleKey): string {
  return role === "personal" ? "/me" : `/me/${role}`;
}

export function RoleIcon({ role, className = "h-5 w-5" }: { role: RoleKey; className?: string }) {
  switch (role) {
    case "learner":
      return <GraduationIcon className={className} />;
    case "mentor":
      return <HandshakeIcon className={className} />;
    case "instructor":
      return <BookIcon className={className} />;
    case "investor":
      return <ChartIcon className={className} />;
    case "organization_admin":
      return <BuildingIcon className={className} />;
    case "platform_admin":
      return <ShieldIcon className={className} />;
    default:
      return <UserIcon className={className} />;
  }
}

/**
 * Pre-designed avatar artwork per role. Each variant is a fixed scene
 * (backdrop motif, figure, emblem) drawn for the role — never generated
 * from a person's name or a colour hash.
 */
const SCENES: Record<RoleKey, { bg: string; ring: string; motif: React.ReactNode; emblem: React.ReactNode }> = {
  personal: {
    bg: "#123B6D",
    ring: "#F2A33C",
    motif: (
      <>
        <circle cx="78" cy="20" r="14" fill="#ffffff" opacity="0.14" />
        <circle cx="16" cy="82" r="18" fill="#ffffff" opacity="0.1" />
      </>
    ),
    emblem: <circle cx="50" cy="86" r="4" fill="#F2A33C" />,
  },
  learner: {
    bg: "#0F766E",
    ring: "#99E5D6",
    motif: (
      <>
        <path d="M8 78c14-8 28-8 42 0v14c-14-8-28-8-42 0Z" fill="#ffffff" opacity="0.22" />
        <path d="M92 78c-14-8-28-8-42 0v14c14-8 28-8 42 0Z" fill="#ffffff" opacity="0.14" />
      </>
    ),
    emblem: (
      <>
        <path d="M50 18 78 30 50 42 22 30Z" fill="#0B2239" />
        <path d="M78 30v12" stroke="#F2A33C" strokeWidth="4" strokeLinecap="round" />
        <circle cx="78" cy="45" r="3.5" fill="#F2A33C" />
      </>
    ),
  },
  mentor: {
    bg: "#7C4A12",
    ring: "#F2A33C",
    motif: (
      <>
        <circle cx="24" cy="26" r="10" fill="#ffffff" opacity="0.16" />
        <circle cx="76" cy="26" r="10" fill="#ffffff" opacity="0.16" />
        <path d="M24 36c6 10 16 15 26 15s20-5 26-15" stroke="#ffffff" strokeWidth="4" fill="none" opacity="0.35" strokeLinecap="round" />
      </>
    ),
    emblem: (
      <path d="M38 84c4-5 8-7 12-7s8 2 12 7l-4 8H42Z" fill="#F2A33C" />
    ),
  },
  instructor: {
    bg: "#1D4E89",
    ring: "#B9D4F2",
    motif: (
      <>
        <rect x="10" y="14" width="80" height="46" rx="6" fill="#ffffff" opacity="0.14" />
        <path d="M20 28h34M20 39h46M20 50h26" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.4" />
      </>
    ),
    emblem: (
      <>
        <path d="M66 78l14-14 6 6-14 14-8 2Z" fill="#F2A33C" />
        <circle cx="34" cy="86" r="4" fill="#ffffff" opacity="0.8" />
      </>
    ),
  },
  investor: {
    bg: "#14532D",
    ring: "#86EFAC",
    motif: (
      <>
        <path d="M10 82 34 58l14 10 24-28" stroke="#ffffff" strokeWidth="5" fill="none" opacity="0.35" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M58 40h14v14" stroke="#F2A33C" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    emblem: (
      <>
        <rect x="34" y="80" width="8" height="12" rx="2" fill="#ffffff" opacity="0.85" />
        <rect x="46" y="74" width="8" height="18" rx="2" fill="#F2A33C" />
        <rect x="58" y="68" width="8" height="24" rx="2" fill="#ffffff" opacity="0.65" />
      </>
    ),
  },
  organization_admin: {
    bg: "#334155",
    ring: "#CBD5E1",
    motif: (
      <>
        <rect x="14" y="34" width="20" height="58" rx="3" fill="#ffffff" opacity="0.16" />
        <rect x="66" y="24" width="20" height="68" rx="3" fill="#ffffff" opacity="0.22" />
        <path d="M20 46h8M20 58h8M72 38h8M72 50h8M72 62h8" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.5" />
      </>
    ),
    emblem: <circle cx="50" cy="88" r="4.5" fill="#F2A33C" />,
  },
  platform_admin: {
    bg: "#0B2239",
    ring: "#F2A33C",
    motif: (
      <>
        <path d="M50 8 84 20v26c0 22-15 38-34 46C31 84 16 68 16 46V20Z" fill="#ffffff" opacity="0.12" />
        <circle cx="50" cy="50" r="30" fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.2" />
      </>
    ),
    emblem: (
      <path d="m40 86 7 7 14-15" stroke="#F2A33C" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    ),
  },
};

export function RoleAvatar({
  role,
  size = "md",
  label,
}: {
  role: RoleKey;
  size?: "sm" | "md" | "lg";
  label?: string;
}) {
  const scene = SCENES[role];
  const box = size === "sm" ? "h-9 w-9" : size === "lg" ? "h-16 w-16" : "h-10 w-10";
  return (
    <span
      className={`relative inline-grid ${box} shrink-0 place-items-center overflow-hidden rounded-full`}
      style={{ background: scene.bg, boxShadow: `inset 0 0 0 2px ${scene.ring}` }}
      role="img"
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        {scene.motif}
        {/* figure */}
        <circle cx="50" cy="46" r="15" fill="#F6E3CE" />
        <path d="M35 44c1-10 7-16 15-16s14 6 15 16c-4-6-9-8-15-8s-11 2-15 8Z" fill="#0B2239" />
        <path d="M24 100c3-17 13-25 26-25s23 8 26 25Z" fill="#ffffff" opacity="0.92" />
        <path d="M42 78h16l-8 10Z" fill={scene.bg} opacity="0.85" />
        {scene.emblem}
      </svg>
    </span>
  );
}

export function currentRoleKey(user: CurrentUser): RoleKey {
  return contextRoleKey(user.acting_context);
}

export { AwardIcon, BriefcaseIcon };
