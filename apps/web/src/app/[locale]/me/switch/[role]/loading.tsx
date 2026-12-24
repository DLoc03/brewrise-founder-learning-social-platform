import { getLocale, getTranslations } from "next-intl/server";
import { OrganizationPickerShell } from "@/components/skeletons";

/**
 * Static-text-first: real title/back link, skeleton organization list
 * only (the role-named subtitle line is reserved; loading.tsx receives
 * no params). Without this boundary the route inherits /me/loading.tsx,
 * so a multi-organization role click flashed the personal dashboard
 * shell before the organization picker rendered.
 */
export default async function Loading() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "auth" });
  return <OrganizationPickerShell title={t("chooseOrganization")} backLabel={t("backToRoles")} />;
}
