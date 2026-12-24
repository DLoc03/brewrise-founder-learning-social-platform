import type { ReactNode } from "react";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { ShieldIcon } from "@/components/icons";
import "../globals.css";
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin", "vietnamese"], variable: "--font-heading" });
const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-body" });
export const metadata = { robots: { index: false, follow: false } };
export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "admin" });
  const platformUrl = process.env.NEXT_PUBLIC_PLATFORM_URL ?? "http://localhost:3003";
  return (
    <html lang={locale} className={`${jakarta.variable} ${inter.variable}`}>
      <body>
        <NextIntlClientProvider>
          <header className="sticky top-0 z-40 bg-white/90 backdrop-blur">
            <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy text-white"><ShieldIcon className="h-5 w-5" /></span>
              <div className="min-w-0">
                <p className="truncate font-bold text-ink">{t("workspaceTitle")}</p>
                <p className="hidden truncate text-xs text-ink/60 sm:block">{t("workspaceSubtitle")}</p>
              </div>
              <a href={`${platformUrl}/${locale}`} className="ml-auto shrink-0 text-sm font-semibold text-navy hover:underline">{t("backToPlatform")}</a>
            </div>
          </header>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
