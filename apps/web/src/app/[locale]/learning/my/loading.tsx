import { getLocale, getTranslations } from "next-intl/server";
import { BookIcon } from "@/components/icons";
import { MyCoursesShell } from "@/components/skeletons";

export default async function Loading() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "learning" });
  return (
    <MyCoursesShell
      icon={<BookIcon className="h-6 w-6" />}
      copy={{
        backLabel: t("backToHub"),
        title: t("myCourses"),
        subtitle: t("myCoursesSubtitle"),
        searchPlaceholder: t("searchMyCoursesPlaceholder"),
        filterLabels: [t("filterStatus"), t("organization"), t("sortBy")],
      }}
    />
  );
}
