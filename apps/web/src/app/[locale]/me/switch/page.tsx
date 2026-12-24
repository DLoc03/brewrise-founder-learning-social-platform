import { getTranslations } from "next-intl/server";
import { RolePicker } from "@/components/role-picker";

/** Static-text-first: title paints immediately; role list data skeletons. */
export default async function SwitchRolePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return (
    <main className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">{t("chooseRole")}</h1>
      <p className="mt-2 text-sm leading-6 text-ink/65">{t("chooseRoleSubtitle")}</p>
      <RolePicker />
    </main>
  );
}
