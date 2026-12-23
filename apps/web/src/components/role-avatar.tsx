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
 * Pre-designed role avatars in one consistent flat style: a faceless bust
 * portrait on a solid vibrant background, simple geometric shapes, subtle
 * two-tone shading, and a soft shadow ellipse at the base. Each role varies
 * background, clothing, hair, and one readable accent (cap, glasses, tie,
 * keycard, shield) so roles stay distinguishable down to 32px.
 * Never generated from a person's name, initials, or a colour hash.
 */
type Look = {
  bg: string;
  shadow: string;
  skin: string;
  skinShade: string;
  hair: string;
  clothing: string;
  clothingShade: string;
  collar: string;
  accent: React.ReactNode;
  headwear?: React.ReactNode;
  face?: React.ReactNode;
  chest?: React.ReactNode;
};

/** Small white badge disc at the lower-right with a simple role glyph. */
function badge(glyph: React.ReactNode) {
  return (
    <>
      <circle cx="79" cy="79" r="13" fill="#ffffff" />
      {glyph}
    </>
  );
}

const LOOKS: Record<RoleKey, Look> = {
  // Reference look: amber ground, teal sweater, white collar.
  personal: {
    bg: "#F2A33C", shadow: "#D9822B", skin: "#F4C39A", skinShade: "#E8A878",
    hair: "#3E2723", clothing: "#14919B", clothingShade: "#0E6E77", collar: "#ffffff",
    accent: badge(<path d="M79 71l2.4 5 5.6.7-4.1 3.9 1.1 5.5-5-2.8-5 2.8 1.1-5.5-4.1-3.9 5.6-.7Z" fill="#F2A33C" />),
  },
  learner: {
    bg: "#0F766E", shadow: "#0A5751", skin: "#EFB98C", skinShade: "#DE9C66",
    hair: "#2B1B12", clothing: "#123B6D", clothingShade: "#0B2A4F", collar: "#ffffff",
    headwear: (
      <>
        <path d="M50 8 82 21 50 34 18 21Z" fill="#0B2239" />
        <path d="M36 27v8c0 5 28 5 28 0v-8l-14 6Z" fill="#123B6D" />
        <path d="M82 21v15" stroke="#F2A33C" strokeWidth="4" strokeLinecap="round" />
        <circle cx="82" cy="39" r="4" fill="#F2A33C" />
      </>
    ),
    chest: <path d="M24 100V82l9-3v21Z" fill="#F2A33C" />,
    accent: badge(
      <>
        <path d="M71 74c2.7-1.4 5.3-1.4 8 .4 2.7-1.8 5.3-1.8 8-.4v11c-2.7-1.4-5.3-1.4-8 .4-2.7-1.8-5.3-1.8-8-.4Z" fill="#0F766E" />
        <path d="M79 74.4v11" stroke="#ffffff" strokeWidth="1.8" />
      </>,
    ),
  },
  mentor: {
    bg: "#E8833A", shadow: "#C4641F", skin: "#E8B48C", skinShade: "#D19464",
    hair: "#5B5B5B", clothing: "#7C3F2C", clothingShade: "#5F2E1F", collar: "#F6E3CE",
    face: (
      <>
        <circle cx="41" cy="44" r="7.5" fill="none" stroke="#0B2239" strokeWidth="3" />
        <circle cx="59" cy="44" r="7.5" fill="none" stroke="#0B2239" strokeWidth="3" />
        <path d="M48.5 44h3M33.5 42l-4-2M66.5 42l4-2" stroke="#0B2239" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
    accent: badge(
      <>
        <rect x="70" y="72" width="18" height="12" rx="5" fill="#E8833A" />
        <path d="M75 84l-2 6 8-6Z" fill="#E8833A" />
        <circle cx="75" cy="78" r="1.8" fill="#ffffff" /><circle cx="80" cy="78" r="1.8" fill="#ffffff" /><circle cx="85" cy="78" r="1.8" fill="#ffffff" />
      </>,
    ),
  },
  instructor: {
    bg: "#3E7CB1", shadow: "#2C5F8A", skin: "#F4C39A", skinShade: "#E8A878",
    hair: "#1F2937", clothing: "#123B6D", clothingShade: "#0B2A4F", collar: "#ffffff",
    chest: (
      <>
        <path d="M42 66h16l-8 16Z" fill="#ffffff" />
        <path d="M47 68h6l-3 14Z" fill="#F2A33C" />
      </>
    ),
    accent: badge(
      <>
        <rect x="70" y="71" width="18" height="13" rx="2" fill="#123B6D" />
        <path d="M73.5 75.5h11M73.5 79.5h7" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        <path d="M75 84v4M83 84v4" stroke="#123B6D" strokeWidth="2.4" strokeLinecap="round" />
      </>,
    ),
  },
  investor: {
    bg: "#1E7A46", shadow: "#145C33", skin: "#D99E6A", skinShade: "#C07F4C",
    hair: "#111827", clothing: "#0B2239", clothingShade: "#061627", collar: "#ffffff",
    chest: (
      <>
        <path d="M42 66h16l-8 16Z" fill="#ffffff" />
        <path d="M47 68h6l-1.5 6L50 88l-1.5-14Z" fill="#0F766E" />
      </>
    ),
    accent: badge(
      <>
        <circle cx="79" cy="79" r="8" fill="#F2A33C" />
        <path d="M74 82l3.5-4 2.5 2 4-5" stroke="#7C4A12" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </>,
    ),
  },
  organization_admin: {
    bg: "#5B7A99", shadow: "#425E7A", skin: "#EFB98C", skinShade: "#DE9C66",
    hair: "#292524", clothing: "#33475B", clothingShade: "#243646", collar: "#ffffff",
    chest: (
      <>
        <path d="M42 66h16l-8 14Z" fill="#E8EEF4" />
        <path d="M60 70l4 8" stroke="#F2A33C" strokeWidth="3" strokeLinecap="round" />
        <rect x="59" y="78" width="11" height="15" rx="2" fill="#ffffff" />
        <circle cx="64.5" cy="83" r="2.6" fill="#5B7A99" />
        <path d="M61.5 91c1-2.6 5-2.6 6 0Z" fill="#F2A33C" />
      </>
    ),
    accent: badge(
      <>
        <rect x="72" y="76" width="6" height="11" fill="#5B7A99" />
        <rect x="80" y="71" width="7" height="16" fill="#123B6D" />
        <path d="M74.5 79.5h2M74.5 83h2M82.5 75h2.5M82.5 78.5h2.5M82.5 82h2.5" stroke="#F2A33C" strokeWidth="1.8" strokeLinecap="round" />
      </>,
    ),
  },
  platform_admin: {
    bg: "#123B6D", shadow: "#0A2A4F", skin: "#E8B48C", skinShade: "#D19464",
    hair: "#0B2239", clothing: "#0F766E", clothingShade: "#0A5751", collar: "#0B2239",
    chest: <path d="M42 66h16l-8 13Z" fill="#0B2239" />,
    accent: badge(
      <>
        <path d="M79 70l8 3v6c0 5.5-3.6 9.4-8 11-4.4-1.6-8-5.5-8-11v-6Z" fill="#123B6D" />
        <path d="m75.5 79 2.6 2.6 4.6-5" stroke="#F2A33C" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </>,
    ),
  },
};

export function RoleAvatar({
  role,
  size = "md",
  label,
}: {
  role: RoleKey;
  size?: "sm" | "md" | "lg" | "xl";
  label?: string;
}) {
  const look = LOOKS[role];
  const box =
    size === "sm" ? "h-9 w-9" : size === "lg" ? "h-16 w-16" : size === "xl" ? "h-28 w-28 sm:h-32 sm:w-32" : "h-10 w-10";
  return (
    <span
      className={`relative inline-grid ${box} shrink-0 place-items-center overflow-hidden rounded-full`}
      role="img"
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <rect width="100" height="100" fill={look.bg} />
        {/* soft shadow ellipse at the base */}
        <ellipse cx="50" cy="93" rx="43" ry="5.5" fill={look.shadow} />
        {/* torso / shoulders */}
        <path d="M11 100V87c0-11 8-17 21-20l10-2h16l10 2c13 3 21 9 21 20v13Z" fill={look.clothing} />
        <path d="M11 100V87c0-11 8-17 21-20l4-1c-7 5-10 12-10 34Z" fill={look.clothingShade} />
        {/* neck */}
        <rect x="43" y="56" width="14" height="13" rx="4" fill={look.skinShade} />
        {/* ears */}
        <circle cx="30" cy="45" r="5" fill={look.skin} />
        <circle cx="70" cy="45" r="5" fill={look.skin} />
        {/* faceless head with two-tone shading */}
        <ellipse cx="50" cy="42" rx="19.5" ry="21" fill={look.skin} />
        <path d="M50 21a19.5 21 0 0 1 0 42c7-3 11-11 11-21S57 24 50 21Z" fill={look.skinShade} opacity="0.55" />
        {/* side-parted hair */}
        <path
          d="M30.5 44c-2-16 6-26 19.5-26S72 28 69.5 44c-.6-8-3.4-13-8-15.5C55 25 44 25.5 37.5 31c-4 3.4-6.4 7.6-7 13Z"
          fill={look.hair}
        />
        {look.face}
        {/* collar */}
        <path d="M41 65l9 9 9-9-3.5-3h-11Z" fill={look.collar} />
        <path d="M41 65l9 9v-9Z" fill={look.collar} opacity="0.82" />
        {look.chest}
        {look.headwear}
        {look.accent}
      </svg>
    </span>
  );
}

export function currentRoleKey(user: CurrentUser): RoleKey {
  return contextRoleKey(user.acting_context);
}

export { AwardIcon, BriefcaseIcon };
