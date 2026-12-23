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
  const data = (await response.json()) as { user: CurrentUser };
  return data.user;
}

export async function login(email: string, secret: string): Promise<CurrentUser> {
  await ensureCsrf();
  const payload: Record<string, string> = { email };
  payload["password"] = secret;
  const data = await request<{ user: CurrentUser }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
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
  return data.user;
}

export async function logout(): Promise<void> {
  await ensureCsrf();
  await request("/api/auth/logout", { method: "POST" });
}

export async function switchContext(context: ActingContext): Promise<ActingContext> {
  await ensureCsrf();
  const data = await request<{ acting_context: ActingContext }>("/api/auth/context", {
    method: "POST",
    body: JSON.stringify(context),
  });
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
