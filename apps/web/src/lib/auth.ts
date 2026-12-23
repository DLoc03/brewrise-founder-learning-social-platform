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

export function notifyAuthChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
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

export async function fetchMe(): Promise<CurrentUser | null> {
  const response = await fetch("/api/auth/me", {
    credentials: "same-origin",
    headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { user?: CurrentUser | null };
  const user = data?.user;
  if (!user || typeof user !== "object") return null;
  // Normalize shape so a partial payload degrades gracefully instead of crashing UI.
  return {
    ...user,
    role_profiles: Array.isArray(user.role_profiles) ? user.role_profiles : [],
    organization_memberships: Array.isArray(user.organization_memberships)
      ? user.organization_memberships.filter((item) => item?.organization?.name)
      : [],
    is_platform_admin: Boolean(user.is_platform_admin),
    acting_context: user.acting_context?.type ? user.acting_context : { type: "personal" },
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
  notifyAuthChanged();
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
  notifyAuthChanged();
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
