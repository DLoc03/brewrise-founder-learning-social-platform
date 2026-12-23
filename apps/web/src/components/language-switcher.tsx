"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { GlobeIcon } from "./icons";

const LOCALES = [
  { code: "en", label: "EN" },
  { code: "vi", label: "VI" },
] as const;

/**
 * EN/VI switch. Primary placement is the avatar dropdown; a compact
 * variant serves guests in the header. Switching keeps the current
 * path and persists the choice in the locale cookie + local storage
 * (no account-locale endpoint exists yet).
 */
export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  function choose(next: string) {
    if (next === locale) return;
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    try {
      window.localStorage.setItem("brewrise-locale", next);
    } catch {
      // storage unavailable; cookie + route still carry the choice
    }
    router.replace(pathname, { locale: next });
    router.refresh();
  }

  return (
    <div
      className={compact ? "flex items-center gap-1" : "flex items-center justify-between gap-3 px-4 py-2.5"}
      role="group"
      aria-label={t("language")}
    >
      {!compact ? (
        <span className="flex items-center gap-2 text-sm font-medium text-ink">
          <GlobeIcon className="h-4 w-4 text-navy" />
          {t("language")}
        </span>
      ) : (
        <GlobeIcon className="h-4 w-4 text-navy" />
      )}
      <span className="flex rounded-full bg-mist p-1">
        {LOCALES.map((item) => (
          <button
            key={item.code}
            type="button"
            onClick={() => choose(item.code)}
            aria-pressed={locale === item.code}
            className={`rounded-full px-2.5 py-1 text-xs font-bold ${
              locale === item.code ? "bg-navy text-white" : "text-ink/60 hover:text-navy"
            }`}
          >
            {item.label}
          </button>
        ))}
      </span>
    </div>
  );
}
