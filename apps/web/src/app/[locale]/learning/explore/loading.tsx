import { getLocale, getTranslations } from "next-intl/server";
import { CompassIcon } from "@/components/icons";
import { ExploreShell } from "@/components/skeletons";

export default async function Loading() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "learning" });
  return (
    <ExploreShell
      icon={<CompassIcon className="h-6 w-6" />}
      copy={{
        backLabel: t("backToHub"),
        title: t("explorePaths"),
        subtitle: t("exploreSubtitle"),
        curatedTitle: t("curatedTitle"),
        catalogueTitle: t("catalogueTitle"),
        searchPlaceholder: t("searchPathsPlaceholder"),
        filterLabels: [t("organization"), t("attainableGate"), t("sortBy"), t("openCohortsOnly")],
      }}
    />
  );
}
