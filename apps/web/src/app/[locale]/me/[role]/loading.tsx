import { getLocale, getTranslations } from "next-intl/server";
import { DashboardShell } from "@/components/skeletons";

/**
 * loading.tsx receives no params, so the role is not known here: paint
 * the static management heading and skeleton the identity region. The
 * page's own shell swaps in the real role avatar/name immediately.
 */
export default async function Loading() {
  const locale = await getLocale();
  const nav = await getTranslations({ locale, namespace: "nav" });
  return <DashboardShell dashboardLabel={nav("dashboard")} />;
}
