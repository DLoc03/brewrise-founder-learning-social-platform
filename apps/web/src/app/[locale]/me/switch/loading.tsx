import { getLocale, getTranslations } from "next-intl/server";
import { RolePickerShell } from "@/components/skeletons";

/**
 * Static-text-first: real title/subtitle, skeleton role list only.
 * Without this boundary the route inherits /me/loading.tsx and flashes
 * the personal dashboard shell before the picker renders.
 */
export default async function Loading() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "auth" });
  return <RolePickerShell title={t("chooseRole")} subtitle={t("chooseRoleSubtitle")} />;
}
