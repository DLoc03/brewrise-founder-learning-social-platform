import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { CompassIcon, UserIcon } from "@/components/icons";

/** Missing or non-public profile: static copy, real 404 status. */
export default async function ProfileNotFound() {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "profile" });
  return (
    <main className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="flex items-center gap-3 text-2xl font-bold text-ink sm:text-3xl">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white">
          <UserIcon className="h-6 w-6" />
        </span>
        {t("title")}
      </h1>
      <section className="mt-6 rounded-[1.75rem] bg-white p-6">
        <h2 className="text-lg font-bold text-ink">{t("notFoundTitle")}</h2>
        <p className="mt-2 text-sm leading-6 text-ink/70">{t("notFoundBody")}</p>
        <Link
          href="/learning/explore"
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
        >
          <CompassIcon className="h-4 w-4" />
          {t("exploreLearning")}
        </Link>
      </section>
    </main>
  );
}
