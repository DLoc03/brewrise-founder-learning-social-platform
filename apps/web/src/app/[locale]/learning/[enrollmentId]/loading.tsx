import { getLocale, getTranslations } from "next-intl/server";
import { CourseWorkspaceShell } from "@/components/skeletons";

export default async function Loading() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "learning" });
  return <CourseWorkspaceShell backLabel={t("backToHub")} />;
}
