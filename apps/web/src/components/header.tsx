import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { AccountMenu } from "./account-menu";

export function Header() {
  const t = useTranslations("nav");
  const brand = useTranslations("brand");
  const items = [
    { label: t("showcase"), href: "/" },
    { label: t("learning"), href: "/learning" },
    { label: t("projects"), href: "/projects" },
    { label: t("connect"), href: null },
    { label: t("profile"), href: null },
  ];
  return (
    <header className="sticky top-0 z-10 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label={brand("name")}>
          <span className="relative grid h-10 w-10 place-items-center rounded-xl bg-navy font-heading text-lg font-bold text-white">
            Br
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-brand" />
          </span>
          <span className="font-heading text-lg font-bold text-ink">{brand("name")}</span>
        </Link>
        <nav className="scroll-area hidden flex-1 items-center gap-1 overflow-x-auto md:flex">
          {items.map((item) =>
            item.href ? (
              <Link key={item.label} href={item.href} className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-ink/70 hover:bg-mist hover:text-navy">
                {item.label}
              </Link>
            ) : (
              <span key={item.label} className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-ink/70">
                {item.label}
              </span>
            ),
          )}
        </nav>
        <details className="group relative ml-auto">
          <summary className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-full bg-mist text-navy" aria-label={t("menu")}>
            <span className="grid grid-cols-3 gap-0.5" aria-hidden>
              {Array.from({ length: 9 }).map((_, i) => (
                <span key={i} className="h-1 w-1 rounded-full bg-current" />
              ))}
            </span>
          </summary>
          <div className="absolute right-0 top-12 grid w-80 grid-cols-[1fr_auto] gap-4 rounded-3xl bg-white p-4 shadow-xl shadow-navy/10">
            <div className="space-y-1">
              {items.map((item) =>
                item.href ? (
                  <Link key={item.label} href={item.href} className="block rounded-2xl px-3 py-2 text-sm font-medium text-ink hover:bg-mist">{item.label}</Link>
                ) : (
                  <div key={item.label} className="rounded-2xl px-3 py-2 text-sm font-medium text-ink hover:bg-mist">{item.label}</div>
                ),
              )}
            </div>
            <div className="rounded-2xl bg-mist p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-navy">{t("create")}</p>
              <p className="mt-2 text-sm text-ink/70">{t("projects")}</p>
            </div>
          </div>
        </details>
        <AccountMenu />
      </div>
    </header>
  );
}
