import { getLocale, getTranslations } from "next-intl/server";
import { ProjectsShell } from "@/components/skeletons";

export default async function Loading() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "projects" });
  return (
    <ProjectsShell
      copy={{
        title: t("title"),
        subtitle: t("subtitle"),
        sectionTitles: [t("mine"), t("pitching"), t("invited"), t("publicReady")],
        createPlaceholder: t("projectNamePlaceholder"),
        createLabel: t("create"),
      }}
    />
  );
}
