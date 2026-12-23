import { getTranslations } from "next-intl/server";
import { ShieldIcon } from "@/components/icons";
import { DelayedSkeleton, SkelCardGrid } from "@/components/skeletons";

/** Static heading as real text; skeleton reserves the console region. */
export default async function AdminLoading({ params }: { params: Promise<{ locale: string }> }) {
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
      <div className="mt-6 grid gap-5 lg:grid-cols-[15rem_1fr]">
        <div className="min-h-14 rounded-[1.75rem] bg-navy lg:min-h-72" aria-hidden />
        <DelayedSkeleton>
          <SkelCardGrid count={6} />
        </DelayedSkeleton>
      </div>
    </main>
  );
}
