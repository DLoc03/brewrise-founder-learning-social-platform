import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { PlatformChrome } from "@/components/platform-chrome";
import { ScrollTopOnNavigate } from "@/components/scroll-top";
import { Providers } from "@/components/providers";
import { routing } from "@/i18n/routing";
import { rootMetadata } from "@/lib/metadata";
import { USER_SNAPSHOT_COOKIE, parseUserSnapshot } from "@/lib/auth";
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
  // Last-known user snapshot (name + acting context) lets the header render
  // the identical role avatar on first paint; /auth/me revalidates behind
  // it. The XSRF cookie presence is the session hint for pre-snapshot
  // sessions. Neither carries sensitive data.
  const cookieStore = await cookies();
  const initialSnapshot = parseUserSnapshot(cookieStore.get(USER_SNAPSHOT_COOKIE)?.value);
  const sessionHint = cookieStore.has("XSRF-TOKEN");
  return (
    <html lang={locale} className={`${jakarta.variable} ${inter.variable}`}>
      <body>
        <NextIntlClientProvider>
          <Providers>
            <ScrollTopOnNavigate />
            <PlatformChrome initialSnapshot={initialSnapshot} sessionHint={sessionHint}>
              {children}
            </PlatformChrome>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
