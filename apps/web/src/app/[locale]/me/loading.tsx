import { getLocale, getTranslations } from "next-intl/server";
import { DashboardShell } from "@/components/skeletons";

export default async function Loading() {
  const locale = await getLocale();
  const roles = await getTranslations({ locale, namespace: "roles" });
  const nav = await getTranslations({ locale, namespace: "nav" });
  return <DashboardShell role="personal" roleLabel={roles("personal")} dashboardLabel={nav("dashboard")} />;
}
