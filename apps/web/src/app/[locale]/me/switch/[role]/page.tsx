import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isRoleKey } from "@/components/role-avatar";
import { RolePicker } from "@/components/role-picker";

/** Static-text-first: title paints immediately; organization list skeletons. */
export default async function SwitchOrganizationPage({
  params,
}: {
  params: Promise<{ locale: string; role: string }>;
}) {
  const { locale, role } = await params;
  if (!isRoleKey(role)) notFound();
  const [t, roles] = await Promise.all([
    getTranslations({ locale, namespace: "auth" }),
    getTranslations({ locale, namespace: "roles" }),
  ]);
  return (
    <main className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">{t("chooseOrganization")}</h1>
      <p className="mt-2 text-sm leading-6 text-ink/65">
        {t("chooseOrganizationSubtitle", { role: roles(role) })}
      </p>
      <RolePicker organizationRole={role} />
    </main>
  );
}
