import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminConsole } from "@/components/admin-console";
import { ShieldIcon } from "@/components/icons";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { ...pageMetadata(locale, "admin"), robots: { index: false, follow: false } };
}

/**
 * Administration zone with its own sidebar layout. The static heading
 * paints on the first frame; the console reserves skeleton geometry
 * for data regions only.
 */
export default async function AdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin" });
  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="flex items-center gap-3 text-2xl font-bold text-ink sm:text-3xl">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-navy text-white">
          <ShieldIcon className="h-6 w-6" />
        </span>
        {t("title")}
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-ink/60">{t("subtitle")}</p>
      <div className="mt-6">
        <AdminConsole />
      </div>
    </main>
  );
}
