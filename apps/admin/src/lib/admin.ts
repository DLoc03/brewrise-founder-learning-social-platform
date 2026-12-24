import { throwIfFailed } from "./api-error";
export type AdminOverview = {
  pending: { mentors: number; investors: number; organizations: number };
  totals: { users: number; organizations: number; audit_entries: number };
};

export type ApprovalItem = {
  id: number;
  kind: "mentor" | "investor" | "organization";
  name: string | null;
  email: string | null;
  description?: string | null;
  requested_at: string | null;
};

export type PlatformRuleItem = {
  id: number;
  slug: string;
  title: string;
  body: string;
  status: string;
  updated_at: string | null;
};

export type AuditEntry = {
  id: number;
  actor: string | null;
  actor_email: string | null;
  acting_context: { type?: string; organization_id?: number; membership_role?: string; role?: string } | null;
  action: string;
  subject_type: string | null;
  subject_id: number | null;
  reason: string | null;
  created_at: string | null;
};

export type OrganizationOverview = {
  organization: { id: number; name: string; slug: string; status: string; description: string | null };
  counts: { members: number; paths: number; cohorts: number };
  members: Array<{
    id: number;
    membership_role: string;
    status: string;
    user: { id: number; name: string; email: string; status: string } | null;
  }>;
};

function csrfToken(): string {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (init?.method && init.method !== "GET") {
    await fetch("/sanctum/csrf-cookie", { credentials: "same-origin" });
  }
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
  return (await response.json()) as T;
}

export const fetchAdminOverview = () => request<AdminOverview>("/api/admin/overview");

export async function fetchApprovals(): Promise<ApprovalItem[]> {
  return (await request<{ approvals: ApprovalItem[] }>("/api/admin/approvals")).approvals;
}

export function decideApproval(item: ApprovalItem, decision: "approve" | "reject", reason: string) {
  const path =
    item.kind === "organization"
      ? `/api/admin/approvals/organizations/${item.id}/decision`
      : `/api/admin/approvals/role-profiles/${item.id}/decision`;
  return request(path, { method: "POST", body: JSON.stringify({ decision, reason }) });
}

export async function fetchRules(): Promise<PlatformRuleItem[]> {
  return (await request<{ rules: PlatformRuleItem[] }>("/api/admin/rules")).rules;
}

export function createRule(title: string, body: string, reason: string) {
  return request("/api/admin/rules", { method: "POST", body: JSON.stringify({ title, body, reason }) });
}

export function archiveRule(id: number, reason: string) {
  return request(`/api/admin/rules/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "archived", reason }),
  });
}

export async function fetchAuditLogs(): Promise<AuditEntry[]> {
  return (await request<{ entries: AuditEntry[] }>("/api/admin/audit-logs")).entries;
}

export const fetchOrganizationOverview = (organizationId: number) =>
  request<OrganizationOverview>(`/api/admin/organizations/${organizationId}/overview`);

export function setMemberStatus(
  organizationId: number,
  memberId: number,
  status: "active" | "suspended",
  reason: string,
) {
  return request(`/api/admin/organizations/${organizationId}/members/${memberId}/status`, {
    method: "POST",
    body: JSON.stringify({ status, reason }),
  });
}
