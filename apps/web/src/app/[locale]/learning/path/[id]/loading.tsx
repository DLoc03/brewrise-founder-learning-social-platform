import { getLocale, getTranslations } from "next-intl/server";
import { PathDetailShell } from "@/components/skeletons";

export default async function Loading() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "learning" });
  return (
    <PathDetailShell
      copy={{
        backLabel: t("backToExplore"),
        statLabels: [t("statModules"), t("statLessons"), t("statAssignments"), t("statCohorts")],
        whatYouLearn: t("whatYouLearn"),
        evidenceCreated: t("evidenceCreated"),
        evidenceBody: t("evidenceBody"),
        curriculum: t("detailCurriculum"),
        instructors: t("detailInstructors"),
        reviews: t("detailReviews"),
        reviewsComing: t("reviewsComing"),
        faq: t("detailFaq"),
      }}
    />
  );
}
