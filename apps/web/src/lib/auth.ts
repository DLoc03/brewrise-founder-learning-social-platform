import { throwIfFailed } from "./api-error";
export type ActingContext =
  | { type: "personal" }
  | { type: "role"; role: string }
  | { type: "organization"; organization_id: number; membership_role: string }
  | { type: "platform" };

export type CurrentUser = {
  id: number;
  name: string;
  email: string;
  locale: string;
  role_profiles: Array<{ id: number; role: string; verification_status: string; current_gate: string | null }>;
  organization_memberships: Array<{
    id: number;
    organization_id: number;
    membership_role: string;
    organization: { id: number; name: string; slug: string };
  }>;
  is_platform_admin: boolean;
  acting_context: ActingContext;
};

/** Fired after login/register/logout/context switch so layout-level UI refreshes. */
export const AUTH_CHANGED_EVENT = "brewrise:auth-changed";

export function notifyAuthChanged(user?: CurrentUser | null): void {
  // Seed the cache with the user the server just returned (login/register)
  // so the header updates immediately; never cache a guest/error result.
  // An explicit null (logout) clears the persisted snapshot; an omitted
  // argument (context switch) keeps it until revalidation refreshes it.
  meCache = user ? { value: user, expiresAt: Date.now() + ME_CACHE_MS } : null;
  if (user) saveUserSnapshot(user);
  else if (user === null) clearUserSnapshot();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

/**
 * Last-known user snapshot (id, display name + acting context only,
 * nothing sensitive) persisted in localStorage and a readable cookie.
 * The id lets nav link straight to the public profile (/profile/{id})
 * on first paint instead of falling back to /me. The server
 * layout reads the cookie and renders the identical role avatar on first
 * paint, so reload never flashes a placeholder or login button while
 * /auth/me revalidates in the background. Cleared on logout and when the
 * server confirms the session is gone (guest result).
 */
export type UserSnapshot = { id?: number; name: string; acting_context: ActingContext };

export const USER_SNAPSHOT_COOKIE = "brewrise-user-snapshot";
const USER_SNAPSHOT_STORAGE_KEY = "brewrise-user-snapshot";

export function parseUserSnapshot(raw: string | undefined | null): UserSnapshot | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(decodeURIComponent(raw)) as Partial<UserSnapshot> | null;
    if (!data || typeof data.name !== "string" || !data.name) return null;
    const context = data.acting_context;
    if (!context || typeof context !== "object" || typeof context.type !== "string") return null;
    const id = typeof data.id === "number" && data.id > 0 ? data.id : undefined;
    return { id, name: data.name, acting_context: context as ActingContext };
  } catch {
    return null;
  }
}

export function saveUserSnapshot(user: CurrentUser): void {
  if (typeof window === "undefined") return;
  const snapshot: UserSnapshot = { id: user.id, name: user.name, acting_context: user.acting_context };
  const encoded = encodeURIComponent(JSON.stringify(snapshot));
  document.cookie = `${USER_SNAPSHOT_COOKIE}=${encoded}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
  try {
    window.localStorage.setItem(USER_SNAPSHOT_STORAGE_KEY, encoded);
  } catch {
    // storage unavailable; the cookie still carries the snapshot
  }
}

export function clearUserSnapshot(): void {
  if (typeof window === "undefined") return;
  document.cookie = `${USER_SNAPSHOT_COOKIE}=; path=/; max-age=0; samesite=lax`;
  try {
    window.localStorage.removeItem(USER_SNAPSHOT_STORAGE_KEY);
  } catch {
    // storage unavailable; cookie already cleared
  }
}

export function readUserSnapshot(): UserSnapshot | null {
  if (typeof window === "undefined") return null;
  const cookie = document.cookie.match(new RegExp(`(?:^|; )${USER_SNAPSHOT_COOKIE}=([^;]*)`));
  const fromCookie = parseUserSnapshot(cookie?.[1]);
  if (fromCookie) return fromCookie;
  try {
    return parseUserSnapshot(window.localStorage.getItem(USER_SNAPSHOT_STORAGE_KEY));
  } catch {
    return null;
  }
}

/**
 * The session cookie is httpOnly, so script cannot read it. The readable
 * XSRF-TOKEN cookie is set alongside an established session and serves as
 * a hint that the browser may be signed in, so the header can show an
 * avatar placeholder instead of a login button while /auth/me resolves.
 */
export function hasSessionHint(): boolean {
  return typeof document !== "undefined" && /(?:^|; )XSRF-TOKEN=/.test(document.cookie);
}

/** Abort a request that takes too long so the interface never hangs blank. */
function timeoutSignal(ms: number): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

function csrfToken(): string {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function ensureCsrf(): Promise<void> {
  await fetch("/sanctum/csrf-cookie", { credentials: "same-origin" });
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    signal: timeoutSignal(15000),
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-XSRF-TOKEN": csrfToken(),
      "X-Requested-With": "XMLHttpRequest",
    },
    ...init,
  });
  await throwIfFailed(response);
  return (await response.json()) as T;
}

// The header, page, and dashboard all ask for the current user at once.
// Dedupe in-flight calls and reuse a successful result briefly so one page
// load makes one /auth/me request instead of a serialized queue of them.
// Guest (401) and error results are NEVER cached: caching them made the
// header keep showing the login button after sign-in until expiry.
let meInFlight: Promise<MeResult> | null = null;
let meCache: { value: CurrentUser; expiresAt: number } | null = null;
const ME_CACHE_MS = 15000;

export type MeResult =
  | { status: "user"; user: CurrentUser }
  | { status: "guest" }
  | { status: "error" };

export function fetchMeState(force = false): Promise<MeResult> {
  if (!force && meCache && meCache.expiresAt > Date.now()) {
    return Promise.resolve({ status: "user", user: meCache.value });
  }
  if (!force && meInFlight) return meInFlight;
  meInFlight = fetchMeWithRetry()
    .then((result) => {
      if (result.status === "user") {
        meCache = { value: result.user, expiresAt: Date.now() + ME_CACHE_MS };
        saveUserSnapshot(result.user);
      } else if (result.status === "guest") {
        // Server confirmed no session: drop the snapshot so the next
        // paint shows the login button immediately, with no avatar flash.
        meCache = null;
        clearUserSnapshot();
      }
      // Error results keep the snapshot: a transient failure must not
      // swap a known avatar for the login button.
      return result;
    })
    .finally(() => {
      meInFlight = null;
    });
  return meInFlight;
}

export function fetchMe(force = false): Promise<CurrentUser | null> {
  return fetchMeState(force).then((result) => (result.status === "user" ? result.user : null));
}

async function fetchMeWithRetry(): Promise<MeResult> {
  const first = await fetchMeFresh();
  if (first.status !== "error") return first;
  // One retry for transient failures (timeout, 5xx, network) so a slow
  // first response after a container rebuild does not read as signed out.
  await new Promise((resolve) => setTimeout(resolve, 600));
  return fetchMeFresh();
}

async function fetchMeFresh(): Promise<MeResult> {
  let response: Response;
  try {
    response = await fetch("/api/auth/me", {
      credentials: "same-origin",
      signal: timeoutSignal(8000),
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
    });
  } catch {
    return { status: "error" };
  }
  if (response.status === 401 || response.status === 419) return { status: "guest" };
  if (!response.ok) return { status: "error" };
  const data = (await response.json().catch(() => null)) as { user?: CurrentUser | null } | null;
  const user = data?.user;
  if (!user || typeof user !== "object") return { status: "error" };
  // Normalize shape so a partial payload degrades gracefully instead of crashing UI.
  return {
    status: "user",
    user: {
      ...user,
      role_profiles: Array.isArray(user.role_profiles) ? user.role_profiles : [],
      organization_memberships: Array.isArray(user.organization_memberships)
        ? user.organization_memberships.filter((item) => item?.organization?.name)
        : [],
      is_platform_admin: Boolean(user.is_platform_admin),
      acting_context: user.acting_context?.type ? user.acting_context : { type: "personal" },
    },
  };
}

export async function login(email: string, secret: string): Promise<CurrentUser> {
  await ensureCsrf();
  const payload: Record<string, string> = { email };
  payload["password"] = secret;
  const data = await request<{ user: CurrentUser }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  notifyAuthChanged(data.user);
  return data.user;
}

export async function register(name: string, email: string, secret: string, locale: string): Promise<CurrentUser> {
  await ensureCsrf();
  const payload: Record<string, string> = { name, email, locale };
  payload["password"] = secret;
  payload["password_confirmation"] = secret;
  const data = await request<{ user: CurrentUser }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  notifyAuthChanged(data.user);
  return data.user;
}

export async function logout(): Promise<void> {
  await ensureCsrf();
  await request("/api/auth/logout", { method: "POST" });
  notifyAuthChanged(null);
}

export async function switchContext(context: ActingContext): Promise<ActingContext> {
  await ensureCsrf();
  const data = await request<{ acting_context: ActingContext }>("/api/auth/context", {
    method: "POST",
    body: JSON.stringify(context),
  });
  notifyAuthChanged();
  return data.acting_context;
}

export type OrganizationMember = {
  id: number;
  membership_role: string;
  status: string;
  user: { id: number; name: string; email: string };
};

export async function fetchOrganizationMembers(organizationId: number): Promise<OrganizationMember[]> {
  const data = await request<{ members: OrganizationMember[] }>(`/api/organizations/${organizationId}/members`);
  return data.members;
}
