"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowRightIcon, RocketIcon } from "./icons";

export const BREWBASE_BANNER_COOKIE = "brewrise-brewbase-banner-dismissed";

/**
 * Dismissible Brewbase introduction. Social/showcase zones only — never
 * inside lessons, pitch review, or evaluation. Dismissal persists in a
 * cookie the server reads, so a dismissed banner never flashes back.
 */
export function BrewbaseBanner({ initialDismissed = false }: { initialDismissed?: boolean }) {
  const t = useTranslations("profile");
  const [dismissed, setDismissed] = useState(initialDismissed);
  if (dismissed) return null;
  return (
    <section className="relative rounded-[1.75rem] bg-navy p-6 text-white">
      <button
        type="button"
        aria-label={t("dismissBanner")}
        onClick={() => {
          document.cookie = `${BREWBASE_BANNER_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 180}; samesite=lax`;
          setDismissed(true);
        }}
        className="absolute right-4 top-4 grid h-8 w-8 cursor-pointer place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
      >
        <span aria-hidden className="text-lg leading-none">×</span>
      </button>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-brand">
        <RocketIcon className="h-4 w-4" />
        {t("brewbaseEyebrow")}
      </p>
      <h2 className="mt-2 pr-8 text-lg font-bold">{t("brewbaseTitle")}</h2>
      <p className="mt-2 text-sm leading-6 text-white/85">{t("brewbaseBody")}</p>
      <Link
        href="/terms"
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white underline-offset-4 hover:underline"
      >
        {t("brewbaseCta")}
        <ArrowRightIcon className="h-4 w-4" />
      </Link>
    </section>
  );
}
