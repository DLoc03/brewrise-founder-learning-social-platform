import { notFound } from "next/navigation";
import { RoleDashboard } from "@/components/role-dashboard";
import { isRoleKey } from "@/components/role-avatar";

export default async function RoleDashboardPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!isRoleKey(role) || role === "personal") notFound();
  return <RoleDashboard role={role} />;
}
