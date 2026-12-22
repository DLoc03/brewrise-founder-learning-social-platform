import { useTranslations } from "next-intl";

export default function HomePage() {
  const t = useTranslations("home");
  const brand = useTranslations("brand");
  const cards = [
    { title: t("learningTitle"), body: t("learningBody") },
    { title: t("projectsTitle"), body: t("projectsBody") },
    { title: t("trustTitle"), body: t("trustBody") },
  ];
  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <section className="rounded-[2rem] bg-white p-8 sm:p-12">
        <p className="text-sm font-semibold text-teal-brand">{brand("tagline")}</p>
        <h1 className="mt-3 max-w-2xl text-4xl font-bold leading-tight text-ink sm:text-5xl">{t("title")}</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-ink/70">{t("subtitle")}</p>
      </section>
      <section className="mt-6 grid gap-4 md:grid-cols-3">
        {cards.map((card) => (
          <article key={card.title} className="rounded-[1.75rem] bg-white p-6">
            <span className="block h-2 w-10 rounded-full bg-amber-brand" />
            <h2 className="mt-4 text-xl font-bold text-navy">{card.title}</h2>
            <p className="mt-2 text-sm leading-6 text-ink/70">{card.body}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
