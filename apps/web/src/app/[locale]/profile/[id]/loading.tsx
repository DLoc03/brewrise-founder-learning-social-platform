import { getLocale, getTranslations } from "next-intl/server";
import { ProfileShell } from "@/components/skeletons";

/** Static-text-first: section titles paint; identity data skeleton only. */
export default async function Loading() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "profile" });
  return (
    <ProfileShell
      copy={{
        about: t("about"),
        roles: t("roles"),
        organizations: t("organizations"),
        badges: t("badges"),
        projects: t("projects"),
        journey: t("journey"),
        brewbaseEyebrow: t("brewbaseEyebrow"),
        brewbaseTitle: t("brewbaseTitle"),
        brewbaseBody: t("brewbaseBody"),
      }}
    />
  );
}
