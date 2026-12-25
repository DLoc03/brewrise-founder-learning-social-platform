"use client";

import { PathDetailShell } from "@/components/skeletons";
import { Toast } from "@/components/feedback";
import { readPageCache, writePageCache } from "@/lib/page-cache";

import { useTranslations } from "next-intl";
import { use, useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { SOURCE_TARGETS, useNavigationSource, withSource } from "@/lib/navigation-context";
import {
  ArrowLeftIcon,
  AwardIcon,
  BookIcon,
  BuildingIcon,
  CheckIcon,
  ChevronDownIcon,
  FlagIcon,
  GraduationIcon,
  LayersIcon,
  PlayIcon,
  ShieldIcon,
  TagIcon,
  UsersIcon,
} from "@/components/icons";
import { useGateLabel } from "@/components/learning-cards";
import { RoleAvatar } from "@/components/role-avatar";
import { Select, btnPrimary, linkButton } from "@/components/ui";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import { enroll, fetchMyLearning, fetchPath, type LearningPath } from "@/lib/learning";

/**
 * Path detail page (ruled hybrid enrollment): card click lands here,
 * official enrollment happens here; quick-enroll on cards is the
 * shortcut. Paid-course slots (price, purchased, CTA variants) are
 * designed in from the start; payment itself is not available yet.
 */
export default function PathDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations("learning");
  const source = useNavigationSource();
  const backTarget = source ? SOURCE_TARGETS[source] : { href: "/learning/explore", labelKey: "backToExplore" };
  const gateLabel = useGateLabel();
  const cached = readPageCache<{ user: CurrentUser | null; path: LearningPath | null; enrollmentId: number | null }>(`learning-path-${id}`);
  const [user, setUser] = useState<CurrentUser | null>(cached?.user ?? null);
  const [path, setPath] = useState<LearningPath | null>(cached?.path ?? null);
  const [enrollmentId, setEnrollmentId] = useState<number | null>(cached?.enrollmentId ?? null);
  const [cohortId, setCohortId] = useState<string>("");
  const [openModule, setOpenModule] = useState<number | null>(null);
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null>(null);
  const [loaded, setLoaded] = useState(Boolean(cached));

  const refresh = useCallback(async () => {
    const [me, detail] = await Promise.all([fetchMe(), fetchPath(Number(id)).catch(() => null)]);
    setUser(me);
    setPath(detail);
    if (detail) {
      const open = detail.cohorts?.find((cohort) => cohort.status === "open");
      if (open) setCohortId(String(open.id));
      setOpenModule(detail.modules?.[0]?.id ?? null);
    }
    let foundId: number | null = null;
    if (me) {
      const mine = await fetchMyLearning();
      const found = mine.find((item) => item.cohort.learning_path.id === Number(id));
      foundId = found?.id ?? null;
      setEnrollmentId(foundId);
    }
    writePageCache(`learning-path-${id}`, { user: me, path: detail, enrollmentId: foundId });
    setLoaded(true);
  }, [id]);

  useEffect(() => {
    refresh().catch(() => setLoaded(true));
  }, [refresh]);

  if (!loaded) {
    return (
      <PathDetailShell
        copy={{
          backLabel: t(backTarget.labelKey),
          statLabels: [t("statModules"), t("statLessons"), t("statAssignments"), t("statCohorts")],
          whatYouLearn: t("whatYouLearn"),
          evidenceCreated: t("evidenceCreated"),
          evidenceBody: t("evidenceBody"),
          curriculum: t("detailCurriculum"),
          instructors: t("detailInstructors"),
          reviews: t("detailReviews"),
          reviewsComing: t("reviewsComing"),
          faq: t("detailFaq"),
        }}
      />
    );
  }
  if (!path) {
    return (
      <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-10">
        <p className="rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("pathNotFound")}</p>
      </main>
    );
  }

  const modules = path.modules ?? [];
  const lessons = modules.reduce((sum, module) => sum + module.lessons.length, 0);
  const assignments = modules.reduce((sum, module) => sum + module.assignments.length, 0);
  const openCohorts = (path.cohorts ?? []).filter((cohort) => cohort.status === "open");
  const instructors = [
    ...new Map(
      (path.cohorts ?? []).flatMap((cohort) => cohort.instructors ?? []).map((item) => [item.user.id, item.user]),
    ).values(),
  ];
  const paid = typeof path.price_amount === "number" && path.price_amount > 0;
  const skills = modules.map((module) => module.title);

  async function handleEnroll() {
    if (!cohortId) return;
    try {
      await enroll(Number(cohortId));
      setToast({ title: t("toastEnrolledTitle"), message: t("enrolled"), tone: "success" });
      await refresh();
    } catch {
      setToast({ title: t("toastEnrollFailedTitle"), message: t("toastEnrollFailedMessage"), tone: "error" });
    }
  }

  const enrollCta = enrollmentId ? (
    <Link href={withSource(`/learning/${enrollmentId}`, source)} className={btnPrimary}>
      <PlayIcon className="h-4 w-4" />
      {t("enterCourse")}
    </Link>
  ) : !user ? (
    <Link href="/login" className={btnPrimary}>
      <PlayIcon className="h-4 w-4" />
      {t("loginToEnroll")}
    </Link>
  ) : paid && !path.purchased ? (
    <span className="inline-flex items-center gap-2 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-ink/60">
      <TagIcon className="h-4 w-4" />
      {t("priceSlot")}: {path.price_amount} {path.price_currency ?? ""} · {t("paidComing")}
    </span>
  ) : openCohorts.length === 0 ? (
    <span className="inline-flex items-center gap-2 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-ink/60">
      {t("noOpenCohort")}
    </span>
  ) : (
    <span className="flex flex-wrap items-center gap-2">
      {openCohorts.length > 1 ? (
        <Select
          ariaLabel={t("chooseCohort")}
          value={cohortId}
          options={openCohorts.map((cohort) => ({ value: String(cohort.id), label: cohort.name }))}
          onChange={setCohortId}
        />
      ) : null}
      <button type="button" onClick={handleEnroll} className={btnPrimary}>
        <PlayIcon className="h-4 w-4" />
        {t("enrollCta")}
        {openCohorts.length === 1 ? `: ${openCohorts[0].name}` : ""}
      </button>
    </span>
  );

  const tabs = [
    ["about", t("detailAbout")],
    ["curriculum", t("detailCurriculum")],
    ["instructors", t("detailInstructors")],
    ["reviews", t("detailReviews")],
    ["faq", t("detailFaq")],
  ] as const;

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <Link href={backTarget.href} className={linkButton}>
        <ArrowLeftIcon className="h-4 w-4" />
        {t(backTarget.labelKey)}
      </Link>

      <section id="about" className="mt-4 rounded-[1.75rem] bg-white p-6 sm:p-8">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
          <BuildingIcon className="h-4 w-4" />
          {path.organization.name}
        </p>
        <h1 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">{path.title}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink/70">{path.summary}</p>
        {path.goal ? <p className="mt-2 max-w-3xl text-sm leading-6 text-ink/70">{path.goal}</p> : null}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {enrollCta}
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink/60">
            <TagIcon className="h-4 w-4 text-navy" />
            {path.purchased ? t("purchased") : paid ? `${path.price_amount} ${path.price_currency ?? ""}` : t("free")}
          </span>
          {path.attainable_gate ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-navy">
              <FlagIcon className="h-3.5 w-3.5" />
              {t("attainableGate")}: {gateLabel(path.attainable_gate)}
            </span>
          ) : null}
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [modules.length, t("statModules")],
            [lessons, t("statLessons")],
            [assignments, t("statAssignments")],
            [(path.cohorts ?? []).length, t("statCohorts")],
          ].map(([value, label]) => (
            <div key={label} className="rounded-3xl bg-mist p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink/50">{label}</dt>
              <dd className="mt-1 text-2xl font-bold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="sticky top-16 z-10 mt-4 flex flex-wrap items-center gap-2 rounded-full bg-white/95 p-2 backdrop-blur">
        <span className="max-w-56 truncate px-2 text-sm font-bold text-ink">{path.title}</span>
        {tabs.map(([anchor, label]) => (
          <a key={anchor} href={`#${anchor}`} className="rounded-full px-3 py-1.5 text-sm font-medium text-ink/70 underline-offset-4 hover:bg-mist hover:text-navy hover:underline">
            {label}
          </a>
        ))}
        <span className="ml-auto">{enrollCta}</span>
      </div>

      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-[1.75rem] bg-white p-6">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
            <CheckIcon className="h-5 w-5 text-teal-brand" />
            {t("whatYouLearn")}
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-ink/75">
            {modules.map((module) => (
              <li key={module.id} className="flex gap-2">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-teal-brand" />
                {module.summary ?? module.title}
              </li>
            ))}
          </ul>
          <h3 className="mt-5 text-sm font-bold text-ink">{t("skillsGain")}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span key={skill} className="rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-navy">{skill}</span>
            ))}
          </div>
        </div>
        <div className="rounded-[1.75rem] bg-white p-6">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
            <ShieldIcon className="h-5 w-5 text-teal-brand" />
            {t("evidenceCreated")}
          </h2>
          <p className="mt-3 text-sm leading-6 text-ink/70">{t("evidenceBody")}</p>
          <p className="mt-3 flex items-center gap-2 text-sm font-medium text-navy">
            <AwardIcon className="h-4 w-4" />
            {t("attainableGate")}: {gateLabel(path.attainable_gate)}
          </p>
        </div>
      </section>

      <section id="curriculum" className="mt-10">
        <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
          <LayersIcon className="h-5 w-5 text-navy" />
          {t("detailCurriculum")}
        </h2>
        <div className="mt-4 space-y-3">
          {modules.map((module, index) => {
            const open = openModule === module.id;
            return (
              <div key={module.id} className="rounded-[1.75rem] bg-white p-5">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenModule(open ? null : module.id)}
                  className="flex w-full cursor-pointer items-center gap-3 text-left"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy text-sm font-bold text-white">{index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-ink">{module.title}</span>
                    <span className="block text-xs text-ink/55">
                      {module.lessons.length} {t("statLessons")} · {module.assignments.length} {t("statAssignments")}
                    </span>
                  </span>
                  <ChevronDownIcon className={`h-5 w-5 shrink-0 text-navy transition ${open ? "rotate-180" : ""}`} />
                </button>
                {open ? (
                  <ul className="mt-3 space-y-1.5 pl-12 text-sm text-ink/75">
                    {module.lessons.map((lesson) => (
                      <li key={lesson.id} className="flex items-center gap-2">
                        <BookIcon className="h-4 w-4 text-navy" />
                        {lesson.title}
                      </li>
                    ))}
                    {module.assignments.map((assignment) => (
                      <li key={assignment.id} className="flex items-center gap-2 font-medium text-navy">
                        <FlagIcon className="h-4 w-4" />
                        {assignment.title}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section id="instructors" className="mt-10">
        <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
          <UsersIcon className="h-5 w-5 text-navy" />
          {t("detailInstructors")}
        </h2>
        {instructors.length === 0 ? (
          <p className="mt-4 rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("noOpenCohort")}</p>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {instructors.map((instructor) => (
              <article key={instructor.id} className="flex items-center gap-3 rounded-[1.75rem] bg-white p-5">
                <RoleAvatar role="instructor" size="lg" label={t("detailInstructors")} />
                <div>
                  <h3 className="font-bold text-ink">{instructor.name}</h3>
                  <p className="text-sm text-ink/60">{path.organization.name}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section id="reviews" className="mt-10 rounded-[1.75rem] bg-white p-6">
        <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
          <GraduationIcon className="h-5 w-5 text-navy" />
          {t("detailReviews")}
        </h2>
        <p className="mt-3 text-sm text-ink/70">{t("reviewsComing")}</p>
      </section>

      <section id="faq" className="mt-10">
        <h2 className="text-xl font-bold text-ink">{t("detailFaq")}</h2>
        <div className="mt-4 space-y-3">
          {[
            [t("faqQ1"), t("faqA1", { gate: gateLabel(path.attainable_gate) })],
            [t("faqQ2"), t("faqA2")],
            [t("faqQ3"), t("faqA3")],
          ].map(([question, answer]) => (
            <details key={question} className="rounded-[1.75rem] bg-white p-5">
              <summary className="cursor-pointer font-semibold text-ink">{question}</summary>
              <p className="mt-2 text-sm leading-6 text-ink/70">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
