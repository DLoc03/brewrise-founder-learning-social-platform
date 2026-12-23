import { getLocale, getTranslations } from "next-intl/server";
import { GraduationIcon } from "@/components/icons";
import { LearningHubShell } from "@/components/skeletons";

/** Static-text-first: real headings from i18n, skeleton data regions only. */
export default async function Loading() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "learning" });
  return (
    <LearningHubShell
      icon={<GraduationIcon className="h-6 w-6" />}
      copy={{
        title: t("title"),
        subtitle: t("hubSubtitle"),
        myCourses: t("myCourses"),
        explorePaths: t("explorePaths"),
        popularPaths: t("popularPaths"),
        popularPathsSub: t("popularPathsSub"),
        freeStarter: t("freeStarter"),
        freeStarterSub: t("freeStarterSub"),
        stageCards: t("stageCards"),
        stageCardsSub: t("stageCardsSub"),
        proofTitle: t("proofTitle"),
        proofBody: t("proofBody"),
        proofLabels: [t("proofPaths"), t("proofOrganizations"), t("proofCohorts")],
        testimonials: t("testimonials"),
        testimonialsComing: t("testimonialsComing"),
        quizTitle: t("quizTitle"),
        quizBody: t("quizBody"),
      }}
    />
  );
}
