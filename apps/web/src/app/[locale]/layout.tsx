import type { ReactNode } from "react";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { MobileAppBar } from "@/components/mobile-app-bar";
import { Providers } from "@/components/providers";
import { routing } from "@/i18n/routing";
import { rootMetadata } from "@/lib/metadata";
import type { Metadata, Viewport } from "next";
import "../globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin", "vietnamese"], variable: "--font-heading" });
const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-body" });

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#123b6d",
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return rootMetadata(locale);
}

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return (
    <html lang={locale} className={`${jakarta.variable} ${inter.variable}`}>
      <body>
        <NextIntlClientProvider>
          <Providers>
            <Header />
            <div className="pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">{children}</div>
            <MobileAppBar />
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
