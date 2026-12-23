"use client";

import { useTranslations } from "next-intl";

export default function LearningError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("errorPage");
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <section className="rounded-[1.75rem] bg-white p-8">
        <h1 className="text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-2 text-sm leading-6 text-ink/70">{t("body")}</p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 cursor-pointer rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white"
        >
          {t("retry")}
        </button>
      </section>
    </main>
  );
}
