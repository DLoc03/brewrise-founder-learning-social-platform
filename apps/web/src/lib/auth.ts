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
  meCache = user ? { value: user, expiresAt: Date.now() + ME_CACHE_MS } : null;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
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
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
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
      }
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
  notifyAuthChanged();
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
