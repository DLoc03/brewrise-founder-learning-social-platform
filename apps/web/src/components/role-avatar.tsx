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
 * Pre-designed avatar artwork per role: a fixed, richer scene per role
 * (gradient backdrop, motif, clothing, prop, emblem) drawn for the role.
 * Never generated from a person's name, initials, or a colour hash.
 */
type Scene = {
  from: string; to: string; ring: string; skin: string; hair: string;
  clothing: string; accent: string;
  backdrop: React.ReactNode; hairStyle: React.ReactNode;
  prop: React.ReactNode; emblem: React.ReactNode;
};

const SCENES: Record<RoleKey, Scene> = {
  personal: {
    from: "#1D4E89", to: "#0B2239", ring: "#F2A33C", skin: "#F6E3CE", hair: "#0B2239",
    clothing: "#F2A33C", accent: "#123B6D",
    backdrop: (<><circle cx="80" cy="18" r="11" fill="#F2A33C" opacity="0.9" />
      <path d="M0 84c16-10 30-12 44-6l12 6c14 6 28 4 44-6v22H0Z" fill="#ffffff" opacity="0.16" />
      <path d="M14 96c12-14 24-22 36-24" stroke="#ffffff" strokeWidth="3" fill="none" strokeDasharray="1 7" strokeLinecap="round" opacity="0.7" /></>),
    hairStyle: <path d="M34 45c0-11 7-18 16-18s16 7 16 18c-5-7-10-9-16-9s-11 2-16 9Z" fill="#0B2239" />,
    prop: <path d="M50 74l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1Z" fill="#ffffff" opacity="0.95" />,
    emblem: <circle cx="82" cy="82" r="9" fill="#F2A33C" stroke="#ffffff" strokeWidth="3" />,
  },
  learner: {
    from: "#14B8A6", to: "#0F766E", ring: "#99E5D6", skin: "#F2C9A0", hair: "#3B2416",
    clothing: "#0B2239", accent: "#F2A33C",
    backdrop: (<><path d="M6 82c13-7 26-7 40 0v13c-14-7-27-7-40 0Z" fill="#ffffff" opacity="0.28" />
      <path d="M94 82c-13-7-26-7-40 0v13c14-7 27-7 40 0Z" fill="#ffffff" opacity="0.18" />
      <circle cx="16" cy="20" r="3" fill="#ffffff" opacity="0.7" /><circle cx="86" cy="14" r="2.5" fill="#F2A33C" /></>),
    hairStyle: (<><path d="M50 16 80 29 50 42 20 29Z" fill="#0B2239" />
      <path d="M36 36v9c0 5 28 5 28 0v-9l-14 6Z" fill="#123B6D" />
      <path d="M80 29v14" stroke="#F2A33C" strokeWidth="4" strokeLinecap="round" /><circle cx="80" cy="46" r="4" fill="#F2A33C" /></>),
    prop: (<><path d="M30 100V84c7-3 13-3 20 1v15Z" fill="#ffffff" /><path d="M70 100V84c-7-3-13-3-20 1v15Z" fill="#E7F6F3" />
      <path d="M50 85v15" stroke="#0F766E" strokeWidth="2.5" /></>),
    emblem: <circle cx="82" cy="82" r="10" fill="#F2A33C" stroke="#ffffff" strokeWidth="3" />,
  },
  mentor: {
    from: "#B45309", to: "#7C4A12", ring: "#F2A33C", skin: "#E8B48C", hair: "#4A4A4A",
    clothing: "#123B6D", accent: "#F2A33C",
    backdrop: (<><rect x="58" y="10" width="34" height="22" rx="9" fill="#ffffff" opacity="0.92" />
      <path d="M66 32l-3 8 11-8Z" fill="#ffffff" opacity="0.92" />
      <circle cx="68" cy="21" r="2.6" fill="#B45309" /><circle cx="76" cy="21" r="2.6" fill="#B45309" /><circle cx="84" cy="21" r="2.6" fill="#F2A33C" />
      <circle cx="16" cy="78" r="14" fill="#ffffff" opacity="0.14" /></>),
    hairStyle: <path d="M34 46c-1-12 6-19 16-19s17 7 16 19c-4-8-9-11-16-11s-12 3-16 11Z" fill="#4A4A4A" />,
    prop: (<><circle cx="42" cy="50" r="7" fill="none" stroke="#0B2239" strokeWidth="2.6" />
      <circle cx="58" cy="50" r="7" fill="none" stroke="#0B2239" strokeWidth="2.6" />
      <path d="M49 50h2" stroke="#0B2239" strokeWidth="2.6" />
      <path d="M38 86c4-5 8-7 12-7s8 2 12 7l-4 8H42Z" fill="#F2A33C" /></>),
    emblem: <circle cx="18" cy="82" r="10" fill="#0F766E" stroke="#ffffff" strokeWidth="3" />,
  },
  instructor: {
    from: "#2563EB", to: "#123B6D", ring: "#B9D4F2", skin: "#F6E3CE", hair: "#1F2937",
    clothing: "#ffffff", accent: "#123B6D",
    backdrop: (<><rect x="8" y="10" width="84" height="44" rx="7" fill="#0B2239" opacity="0.45" />
      <path d="M17 23h30M17 33h44M17 43h24" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
      <path d="M70 40l10-10M80 30h-8M80 30v8" stroke="#F2A33C" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>),
    hairStyle: <path d="M33 47c-2-13 6-20 17-20s19 7 17 20c-6-9-11-12-17-12s-11 3-17 12Z" fill="#1F2937" />,
    prop: (<><path d="M44 76h12l-6 14Z" fill="#F2A33C" /><path d="M47 76h6l-3 6Z" fill="#B45309" />
      <path d="M72 96l16-22 5 4-14 20Z" fill="#F2A33C" /></>),
    emblem: <circle cx="82" cy="82" r="10" fill="#ffffff" stroke="#F2A33C" strokeWidth="3" />,
  },
  investor: {
    from: "#16A34A", to: "#14532D", ring: "#86EFAC", skin: "#D99E6A", hair: "#111827",
    clothing: "#0B2239", accent: "#F2A33C",
    backdrop: (<><path d="M8 84 32 60l13 10 25-30" stroke="#ffffff" strokeWidth="5" fill="none" opacity="0.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M56 40h14v14" stroke="#F2A33C" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="18" cy="20" r="10" fill="#F2A33C" opacity="0.9" /><path d="M18 14v12M14.5 17.5c1-1.6 6-1.6 7 0M14.5 22.5c1 1.6 6 1.6 7 0" stroke="#7C4A12" strokeWidth="2" fill="none" strokeLinecap="round" /></>),
    hairStyle: <path d="M34 45c0-11 7-18 16-18s16 7 16 18c-5-6-10-8-16-8s-11 2-16 8Z" fill="#111827" />,
    prop: (<><path d="M40 76l10 12 10-12-4-4H44Z" fill="#ffffff" /><path d="M47 76h6l-3 16Z" fill="#0F766E" />
      <rect x="66" y="84" width="7" height="12" rx="2" fill="#ffffff" opacity="0.85" />
      <rect x="76" y="77" width="7" height="19" rx="2" fill="#F2A33C" /></>),
    emblem: <circle cx="18" cy="84" r="9" fill="#F2A33C" stroke="#ffffff" strokeWidth="3" />,
  },
  organization_admin: {
    from: "#475569", to: "#1E293B", ring: "#CBD5E1", skin: "#F2C9A0", hair: "#292524",
    clothing: "#123B6D", accent: "#F2A33C",
    backdrop: (<><rect x="10" y="36" width="22" height="60" rx="3" fill="#ffffff" opacity="0.2" />
      <rect x="68" y="22" width="22" height="74" rx="3" fill="#ffffff" opacity="0.3" />
      <path d="M17 48h8M17 60h8M17 72h8M75 36h8M75 48h8M75 60h8M75 72h8" stroke="#F2A33C" strokeWidth="4" strokeLinecap="round" opacity="0.85" /></>),
    hairStyle: <path d="M33 48c-3-14 5-22 17-22s20 8 17 22c-5-10-10-14-17-14s-12 4-17 14Z" fill="#292524" />,
    prop: (<><rect x="60" y="80" width="16" height="20" rx="3" fill="#ffffff" />
      <circle cx="68" cy="87" r="3.4" fill="#123B6D" /><path d="M63 97c1.5-3.4 8.5-3.4 10 0Z" fill="#F2A33C" />
      <path d="M44 76h12l-6 10Z" fill="#ffffff" opacity="0.9" /></>),
    emblem: <circle cx="18" cy="20" r="8" fill="#F2A33C" stroke="#ffffff" strokeWidth="3" />,
  },
  platform_admin: {
    from: "#123B6D", to: "#050F1D", ring: "#F2A33C", skin: "#E8B48C", hair: "#0B2239",
    clothing: "#0F766E", accent: "#F2A33C",
    backdrop: (<><path d="M50 4 86 17v29c0 24-16 41-36 50C30 87 14 70 14 46V17Z" fill="#ffffff" opacity="0.13" />
      <circle cx="18" cy="20" r="2.4" fill="#F2A33C" /><circle cx="84" cy="30" r="2" fill="#ffffff" opacity="0.8" />
      <circle cx="78" cy="74" r="2.4" fill="#F2A33C" /></>),
    hairStyle: <path d="M34 45c0-12 7-19 16-19s16 7 16 19c-5-7-10-10-16-10s-11 3-16 10Z" fill="#0B2239" />,
    prop: (<><circle cx="70" cy="84" r="7" fill="none" stroke="#F2A33C" strokeWidth="4" />
      <path d="M75 89l10 10M81 95l5-5" stroke="#F2A33C" strokeWidth="4" strokeLinecap="round" />
      <path d="m38 88 7 7 14-15" stroke="#ffffff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>),
    emblem: <circle cx="82" cy="18" r="8" fill="#0F766E" stroke="#ffffff" strokeWidth="3" />,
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
  const gradientId = `role-avatar-${role}`;
  return (
    <span
      className={`relative inline-grid ${box} shrink-0 place-items-center overflow-hidden rounded-full`}
      style={{ boxShadow: `inset 0 0 0 2px ${scene.ring}` }}
      role="img"
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={scene.from} />
            <stop offset="100%" stopColor={scene.to} />
          </linearGradient>
        </defs>
        <rect width="100" height="100" fill={`url(#${gradientId})`} />
        {scene.backdrop}
        {/* figure */}
        <path d="M22 100c3-18 14-27 28-27s25 9 28 27Z" fill={scene.clothing} />
        <path d="M42 76h16l-8 11Z" fill={scene.accent} opacity="0.9" />
        <rect x="45" y="62" width="10" height="13" rx="4" fill={scene.skin} />
        <circle cx="50" cy="48" r="16" fill={scene.skin} />
        <circle cx="44" cy="50" r="1.9" fill="#0B2239" />
        <circle cx="56" cy="50" r="1.9" fill="#0B2239" />
        <path d="M44 58c3.5 3 8.5 3 12 0" stroke="#0B2239" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <circle cx="38.5" cy="56" r="3" fill="#F2A33C" opacity="0.45" />
        <circle cx="61.5" cy="56" r="3" fill="#F2A33C" opacity="0.45" />
        {scene.hairStyle}
        {scene.prop}
        {scene.emblem}
      </svg>
    </span>
  );
}

export function currentRoleKey(user: CurrentUser): RoleKey {
  return contextRoleKey(user.acting_context);
}

export { AwardIcon, BriefcaseIcon };
