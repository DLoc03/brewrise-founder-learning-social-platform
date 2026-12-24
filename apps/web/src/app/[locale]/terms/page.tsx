import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShieldIcon } from "@/components/icons";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "terms" });
  return {
    ...pageMetadata(locale, "profile"),
    title: { absolute: `${t("title")} | Brewrise` },
    description: t("subtitle"),
  };
}

const SECTIONS = ["reputation", "evidence", "paid", "brewbase"] as const;

/** Platform rules live here, not as explainer cards on profile screens. */
export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "terms" });
  return (
    <main className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="flex items-center gap-3 text-2xl font-bold text-ink sm:text-3xl">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-navy text-white">
          <ShieldIcon className="h-6 w-6" />
        </span>
        {t("title")}
      </h1>
      <p className="mt-3 text-sm leading-6 text-ink/65">{t("subtitle")}</p>
      <div className="mt-6 space-y-4">
        {SECTIONS.map((section) => (
          <section key={section} className="rounded-[1.75rem] bg-white p-6">
            <h2 className="text-lg font-bold text-ink">{t(`${section}Title`)}</h2>
            <p className="mt-2 text-sm leading-7 text-ink/75">{t(`${section}Body`)}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
