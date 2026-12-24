import type { Project } from "./projects";
import { throwIfFailed } from "./api-error";

export type Commitment = {
  id: number; investor_connection_id: number; project_id: number; investor_user_id: number;
  proposed_by_user_id: number; amount: string; currency: string; type: string; note: string | null;
  status: string; investor_confirmed_at: string | null; founder_confirmed_at: string | null;
  confirmed_at: string | null; project?: Project;
};
export type InvestorConnection = {
  id: number; project_id: number; investor_user_id: number; status: string; message: string | null;
  project?: Project; investor?: { id: number; name: string; email: string };
  commitments?: Commitment[];
};
export type DiscoverProject = Project & { my_connection: InvestorConnection | null; is_own_project: boolean };
export type ConnectionLists = { as_investor: InvestorConnection[]; incoming: InvestorConnection[] };
export type Portfolio = { portfolio: Commitment[]; pipeline: Commitment[] };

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
export const fetchDiscoverProjects = async (): Promise<DiscoverProject[]> =>
  (await request<{ projects: DiscoverProject[] }>("/api/investor/projects")).projects ?? [];
export const fetchConnections = () => request<ConnectionLists>("/api/connections");
export const fetchPortfolio = () => request<Portfolio>("/api/investor/portfolio");
export const requestConnection = (projectId: number, message: string) =>
  request(`/api/projects/${projectId}/connections`, { method: "POST", body: JSON.stringify({ message }) });
export const respondConnection = (id: number, decision: "accepted" | "declined") =>
  request(`/api/connections/${id}/respond`, { method: "POST", body: JSON.stringify({ decision }) });
export const proposeCommitment = (connectionId: number, terms: { amount: number; currency: string; type: string; note: string }) =>
  request(`/api/connections/${connectionId}/commitments`, { method: "POST", body: JSON.stringify(terms) });
export const confirmCommitment = (id: number) => request(`/api/commitments/${id}/confirm`, { method: "POST" });
export const declineCommitment = (id: number) => request(`/api/commitments/${id}/decline`, { method: "POST" });
