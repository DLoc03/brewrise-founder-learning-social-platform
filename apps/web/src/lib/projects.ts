import { throwIfFailed } from "./api-error";
export type GateCriterion = { key: string; title: string; passed: boolean; next_action: string | null; missing_fields?: string[] };
export type Gate = { passed: boolean; criteria: GateCriterion[]; next_missing: GateCriterion | null } | null;
export type Evidence = { id: number; kind: string; title: string; description: string | null; trust_label: string; user?: { name: string }; confirmed_by?: { name: string } | null };
export type Feedback = { id: number; kind: string; body: string; status: string; author?: { name: string } };
export type Project = {
  id: number; name: string; summary: string | null; problem: string | null; target_customer: string | null;
  solution: string | null; business_model: string | null; funding_ask: string | null;
  visibility: string; stage: string; pitch_status: string; brewbase_workspace_url: string | null;
  organization?: { id: number; name: string } | null;
  members?: Array<{ user_id: number; role: string; user: { id: number; name: string } }>;
  mentors?: Array<{ mentor_user_id: number; status: string; mentor: { id: number; name: string } }>;
  evidence?: Evidence[]; feedback?: Feedback[]; gate?: Gate;
};
export type ProjectLists = { mine: Project[]; pitching: Project[]; invited_to_mentor: Project[]; public_founder_ready: Project[] };

function csrfToken(): string {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (init?.method && init.method !== "GET") await fetch("/sanctum/csrf-cookie", { credentials: "same-origin" });
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-XSRF-TOKEN": csrfToken(), "X-Requested-With": "XMLHttpRequest" },
    ...init,
  });
  await throwIfFailed(response);
  return (await response.json()) as T;
}
export const fetchProjects = () => request<ProjectLists>("/api/projects");
export async function fetchProject(id: number): Promise<Project> {
  return (await request<{ project: Project }>(`/api/projects/${id}`)).project;
}
export async function createProject(name: string): Promise<Project> {
  return (await request<{ project: Project }>("/api/projects", { method: "POST", body: JSON.stringify({ name }) })).project;
}
export async function updateProject(id: number, fields: Record<string, string>): Promise<Project> {
  return (await request<{ project: Project }>(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify(fields) })).project;
}
export const addEvidence = (id: number, title: string) =>
  request(`/api/projects/${id}/evidence`, { method: "POST", body: JSON.stringify({ kind: "problem_evidence", title }) });
export const confirmEvidence = (id: number, evidenceId: number) =>
  request(`/api/projects/${id}/evidence/${evidenceId}/confirm`, { method: "POST" });
export const acceptMentor = (id: number) => request(`/api/projects/${id}/mentors/accept`, { method: "POST" });
export const addFeedback = (id: number, kind: string, body: string) =>
  request(`/api/projects/${id}/feedback`, { method: "POST", body: JSON.stringify({ kind, body }) });
export const resolveFeedback = (id: number, feedbackId: number) =>
  request(`/api/projects/${id}/feedback/${feedbackId}/resolve`, { method: "POST" });
