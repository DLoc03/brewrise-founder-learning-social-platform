import { getTranslations } from "next-intl/server";
import { AdminConsole } from "@/components/admin-console";
export default async function AdminHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin" });
  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">{t("title")}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-ink/60">{t("subtitle")}</p>
      <div className="mt-6"><AdminConsole /></div>
    </main>
  );
}
