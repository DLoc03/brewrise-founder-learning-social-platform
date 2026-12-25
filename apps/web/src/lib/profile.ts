import { throwIfFailed } from "./api-error";
/**
 * Public profile contract (BR-008).
 *
 * GET    /api/profiles/{user}              -> { data: PublicProfile }
 * PATCH  /api/profiles/{user}              { headline, introduction, visibility } (owner)
 * POST   /api/profiles/{user}/credentials  { title, issuer } (owner)
 *
 * Every payload is normalized defensively: malformed rows are dropped and
 * missing collections default to empty, so a partial backend response can
 * never white-screen the profile page. Raw enum keys are kept as data here
 * and localized at render time; unknown keys are never shown raw.
 */

export const TRUST_LABELS = [
  "self_declared",
  "document_checked",
  "confirmed_by_related_party",
  "system_recorded",
] as const;
export type TrustLabel = (typeof TRUST_LABELS)[number];

export function isTrustLabel(value: unknown): value is TrustLabel {
  return typeof value === "string" && (TRUST_LABELS as readonly string[]).includes(value);
}

export type ProfileRole = {
  role: string;
  status: string | null;
  verification_status: string | null;
  current_gate: string | null;
};

export type ProfileOrganization = {
  id: number;
  name: string;
  slug: string | null;
  membership_role: string | null;
};

export type ProfileProject = {
  id: number;
  name: string;
  stage: string | null;
  visibility: string | null;
};

export type ProfileEvidence = {
  id: number;
  title: string;
  kind: string | null;
  trust_label: string | null;
  confirmed_by: { id: number; name: string } | null;
};

export type ProfileBadge = {
  id: number;
  code: string | null;
  title: string;
  description: string | null;
  trust_label: string | null;
  awarded_at: string | null;
  evidence: ProfileEvidence | null;
};

export type ProfileCredential = {
  id: number;
  title: string;
  issuer: string | null;
  trust_label: string | null;
  issued_on: string | null;
};

export type ProfileJourneyItem = {
  id: number;
  kind: string | null;
  title: string;
  occurred_at: string | null;
  trust_label: string | null;
};

export type PublicProfile = {
  id: number;
  name: string;
  headline: string | null;
  introduction: string | null;
  visibility: string | null;
  roles: ProfileRole[];
  organizations: ProfileOrganization[];
  projects: ProfileProject[];
  badges: ProfileBadge[];
  credentials: ProfileCredential[];
  journey: ProfileJourneyItem[];
  /** preview = guest limited view; full = signed-in complete profile. */
  access: "preview" | "full";
  primary_role: string | null;
  is_owner: boolean;
  can_edit: boolean;
};

export type ProfilePatch = {
  headline: string | null;
  introduction: string | null;
  visibility: string;
};

/**
 * Owner detection tolerant of id shapes (number from the API, string from
 * a route param or snapshot). Only an exact positive-id match counts —
 * guests (null/undefined) and other users never match.
 */
export function isProfileOwner(
  viewerId: number | string | null | undefined,
  profileId: number | string | null | undefined,
): boolean {
  const viewer = typeof viewerId === "string" ? Number(viewerId) : viewerId;
  const profile = typeof profileId === "string" ? Number(profileId) : profileId;
  return (
    typeof viewer === "number" && Number.isFinite(viewer) && viewer > 0 &&
    typeof profile === "number" && Number.isFinite(profile) && profile > 0 &&
    viewer === profile
  );
}

/** Own-profile destination: the public profile when the id is known, else /me. */
export function ownProfileHref(userId: number | null | undefined): string {
  return typeof userId === "number" && userId > 0 ? `/profile/${userId}` : "/me";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function asId(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Accept { data: … }, { profile: … } or a bare object, in that order. */
function unwrap(payload: unknown): Record<string, unknown> | null {
  const record = asRecord(payload);
  if (!record) return null;
  return asRecord(record.data) ?? asRecord(record.profile) ?? record;
}

function normalizeEvidence(raw: unknown): ProfileEvidence | null {
  const item = asRecord(raw);
  const id = item ? asId(item.id) : null;
  const title = item ? asString(item.title) : null;
  if (!item || id === null || !title) return null;
  const confirmedBy = asRecord(item.confirmed_by);
  const confirmedId = confirmedBy ? asId(confirmedBy.id) : null;
  const confirmedName = confirmedBy ? asString(confirmedBy.name) : null;
  return {
    id,
    title,
    kind: asString(item.kind),
    trust_label: asString(item.trust_label),
    confirmed_by:
      confirmedId !== null && confirmedName ? { id: confirmedId, name: confirmedName } : null,
  };
}

/** Normalize any profile-shaped payload; null when it cannot be a profile. */
export function normalizeProfile(payload: unknown): PublicProfile | null {
  const data = unwrap(payload);
  const id = data ? asId(data.id) : null;
  const name = data ? asString(data.name) : null;
  if (!data || id === null || !name) return null;

  const roles = asArray(data.roles).flatMap((raw): ProfileRole[] => {
    const item = asRecord(raw);
    const role = item ? asString(item.role) : null;
    if (!item || !role) return [];
    return [
      {
        role,
        status: asString(item.status),
        verification_status: asString(item.verification_status),
        current_gate: asString(item.current_gate),
      },
    ];
  });

  const organizations = asArray(data.organizations).flatMap((raw): ProfileOrganization[] => {
    const item = asRecord(raw);
    const orgId = item ? asId(item.id) : null;
    const orgName = item ? asString(item.name) : null;
    if (!item || orgId === null || !orgName) return [];
    return [
      {
        id: orgId,
        name: orgName,
        slug: asString(item.slug),
        membership_role: asString(item.membership_role),
      },
    ];
  });

  const projects = asArray(data.projects).flatMap((raw): ProfileProject[] => {
    const item = asRecord(raw);
    const projectId = item ? asId(item.id) : null;
    const projectName = item ? asString(item.name) : null;
    if (!item || projectId === null || !projectName) return [];
    return [
      {
        id: projectId,
        name: projectName,
        stage: asString(item.stage),
        visibility: asString(item.visibility),
      },
    ];
  });

  const badges = asArray(data.badges).flatMap((raw): ProfileBadge[] => {
    const item = asRecord(raw);
    const badgeId = item ? asId(item.id) : null;
    const title = item ? asString(item.title) : null;
    if (!item || badgeId === null || !title) return [];
    return [
      {
        id: badgeId,
        code: asString(item.code),
        title,
        description: asString(item.description),
        trust_label: asString(item.trust_label),
        awarded_at: asString(item.awarded_at),
        evidence: normalizeEvidence(item.evidence),
      },
    ];
  });

  const credentials = asArray(data.credentials).flatMap((raw): ProfileCredential[] => {
    const item = asRecord(raw);
    const credentialId = item ? asId(item.id) : null;
    const title = item ? asString(item.title) : null;
    if (!item || credentialId === null || !title) return [];
    return [
      {
        id: credentialId,
        title,
        issuer: asString(item.issuer),
        trust_label: asString(item.trust_label),
        issued_on: asString(item.issued_on),
      },
    ];
  });

  const journey = asArray(data.journey).flatMap((raw): ProfileJourneyItem[] => {
    const item = asRecord(raw);
    const itemId = item ? asId(item.id) : null;
    const title = item ? asString(item.title) : null;
    if (!item || itemId === null || !title) return [];
    return [
      {
        id: itemId,
        kind: asString(item.kind),
        title,
        occurred_at: asString(item.occurred_at),
        trust_label: asString(item.trust_label),
      },
    ];
  });

  return {
    id,
    name,
    headline: asString(data.headline),
    introduction: asString(data.introduction),
    visibility: asString(data.visibility),
    roles,
    organizations,
    projects,
    badges,
    credentials,
    journey,
    access: data.access === "preview" ? "preview" : "full",
    primary_role: asString(data.primary_role),
    is_owner: Boolean(data.is_owner),
    can_edit: Boolean(data.can_edit),
  };
}

export type ProfileFetchResult =
  | { status: "ok"; profile: PublicProfile }
  | { status: "not_found" }
  | { status: "error" };

async function readProfileResponse(response: Response): Promise<ProfileFetchResult> {
  if (response.status === 404 || response.status === 403) return { status: "not_found" };
  if (!response.ok) return { status: "error" };
  const profile = normalizeProfile(await response.json().catch(() => null));
  return profile ? { status: "ok", profile } : { status: "error" };
}

/**
 * Server-side fetch for SSR + metadata. Talks to the API directly
 * (API_INTERNAL_URL, falling back to localhost:8000 like next.config
 * rewrites) and forwards the visitor's cookies so an owner viewing a
 * private profile, and is_owner/can_edit, resolve correctly.
 */
export async function fetchProfileServer(
  userId: string | number,
  cookieHeader?: string | null,
  origin?: string | null,
): Promise<ProfileFetchResult> {
  const base = (process.env.API_INTERNAL_URL ?? "http://localhost:8000").replace(/\/$/, "");
  try {
    const response = await fetch(`${base}/api/profiles/${encodeURIComponent(String(userId))}`, {
      headers: {
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
        // Sanctum only treats a request as stateful (session cookie auth)
        // when Origin/Referer matches a stateful domain. A server-side
        // fetch sends neither by default, so the forwarded session cookie
        // was ignored, the owner resolved as a guest, and the edit button
        // never rendered. Forward the page origin to fix owner detection.
        ...(origin ? { Origin: origin, Referer: `${origin}/` } : {}),
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    return await readProfileResponse(response);
  } catch {
    return { status: "error" };
  }
}

/** Client-side fetch through the same-origin /api rewrite. */
export async function fetchProfile(userId: string | number): Promise<ProfileFetchResult> {
  try {
    const response = await fetch(`/api/profiles/${encodeURIComponent(String(userId))}`, {
      credentials: "same-origin",
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
    });
    return await readProfileResponse(response);
  } catch {
    return { status: "error" };
  }
}

function csrfToken(): string {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  await fetch("/sanctum/csrf-cookie", { credentials: "same-origin" });
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-XSRF-TOKEN": csrfToken(),
      "X-Requested-With": "XMLHttpRequest",
    },
    ...init,
  });
  await throwIfFailed(response);
  return (await response.json().catch(() => null)) as T;
}

/** Owner-only profile edit. Returns the normalized profile when echoed back. */
export async function updateProfile(
  userId: number,
  patch: ProfilePatch,
): Promise<PublicProfile | null> {
  const payload = await request<unknown>(`/api/profiles/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  return normalizeProfile(payload);
}

/** Owner-only external credential. Always lands self-declared server-side. */
export async function addCredential(
  userId: number,
  credential: { title: string; issuer: string },
): Promise<void> {
  await request(`/api/profiles/${userId}/credentials`, {
    method: "POST",
    body: JSON.stringify(credential),
  });
}
