"use client";

import { LearningHubShell } from "@/components/skeletons";
import { Toast } from "@/components/feedback";
import { readPageCache, writePageCache } from "@/lib/page-cache";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { AwardIcon, BookIcon, BuildingIcon, CompassIcon, FlagIcon, GraduationIcon, PlayIcon, QuoteIcon, ShieldIcon, SparkIcon, TagIcon } from "@/components/icons";
import { ExploreLink } from "@/components/ui";
import { useGateLabel } from "@/components/learning-cards";
import { EnrollmentCard, PathCard, SectionHeader } from "@/components/learning-cards";
import { CompletionPreservedNote, coveragePercent, isCompletionPreserved } from "@/components/progress-note";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import { enroll, fetchMyLearning, fetchPaths, type Enrollment, type LearningPath } from "@/lib/learning";

const PREVIEW = 3;

export default function LearningHubPage() {
  const t = useTranslations("learning");
  const gateLabel = useGateLabel();
  const cached = readPageCache<{ user: CurrentUser | null; paths: LearningPath[]; enrollments: Enrollment[] }>("learning-hub");
  const [user, setUser] = useState<CurrentUser | null>(cached?.user ?? null);
  const [paths, setPaths] = useState<LearningPath[]>(cached?.paths ?? []);
  const [enrollments, setEnrollments] = useState<Enrollment[]>(cached?.enrollments ?? []);
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null>(null);
  const [loaded, setLoaded] = useState(Boolean(cached));

  const refresh = useCallback(async () => {
    const [me, publicPaths] = await Promise.all([fetchMe(), fetchPaths()]);
    setUser(me);
    setPaths(publicPaths);
    const mine = me ? await fetchMyLearning() : [];
    setEnrollments(mine);
    writePageCache("learning-hub", { user: me, paths: publicPaths, enrollments: mine });
    setLoaded(true);
  }, []);

  useEffect(() => {
    refresh().catch(() => setLoaded(true));
  }, [refresh]);

  const continueEnrollment =
    enrollments.find((item) => !item.progress.completed) ??
    enrollments.find((item) => item.progress.completion_preserved && (item.progress.new_required_count ?? 0) > 0) ??
    null;
  const enrolledPathIds = new Set(enrollments.map((item) => item.cohort.learning_path.id));
  const enrollmentByPath = new Map(enrollments.map((item) => [item.cohort.learning_path.id, item.id]));
  const openPaths = paths.filter((path) => path.cohorts?.some((cohort) => cohort.status === "open"));
  const freePaths = paths.filter((path) => !(typeof path.price_amount === "number" && path.price_amount > 0));
  const openCohortCount = paths.reduce((sum, path) => sum + (path.cohorts?.filter((c) => c.status === "open").length ?? 0), 0);
  const exploreHighlights = paths.filter((path) => !enrolledPathIds.has(path.id)).slice(0, PREVIEW);
  const organizations = [...new Map(paths.map((path) => [path.organization.id, path.organization])).values()];
  const gates = [...new Set(paths.map((path) => path.attainable_gate).filter(Boolean))] as string[];

  async function act(action: () => Promise<void>) {
    try {
      await action();
      setToast({ title: t("toastEnrolledTitle"), message: t("enrolled"), tone: "success" });
      await refresh();
    } catch {
      setToast({ title: t("toastEnrollFailedTitle"), message: t("toastEnrollFailedMessage"), tone: "error" });
    }
  }

  // Static-text-first: headings/subtitles/section titles paint as real
  // text immediately; only data cards and counts skeleton.
  if (!loaded) {
    return (
      <LearningHubShell
        icon={<GraduationIcon className="h-6 w-6" />}
        copy={{
          title: t("title"),
          subtitle: t("hubSubtitle"),
          myCourses: t("myCourses"),
          explorePaths: t("explorePaths"),
          popularPaths: t("popularPaths"),
          popularPathsSub: t("popularPathsSub"),
          freeStarter: t("freeStarter"),
          freeStarterSub: t("freeStarterSub"),
          stageCards: t("stageCards"),
          stageCardsSub: t("stageCardsSub"),
          proofTitle: t("proofTitle"),
          proofBody: t("proofBody"),
          proofLabels: [t("proofPaths"), t("proofOrganizations"), t("proofCohorts")],
          testimonials: t("testimonials"),
          testimonialsComing: t("testimonialsComing"),
          quizTitle: t("quizTitle"),
          quizBody: t("quizBody"),
        }}
      />
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="flex items-center gap-3 text-2xl font-bold text-ink sm:text-3xl">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white"><GraduationIcon className="h-6 w-6" /></span>
        {t("title")}
      </h1>
      <p className="mt-2 text-sm text-ink/60">{t("hubSubtitle")}</p>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      {!user ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <p className="text-sm text-ink/70">{t("loginPrompt")}</p>
          <Link href="/login" className="mt-4 inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            <PlayIcon className="h-4 w-4" />
            {t("login")}
          </Link>
        </section>
      ) : null}

      {user && continueEnrollment ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6" aria-label={t("continueTitle")}>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-teal-brand">
            <PlayIcon className="h-4 w-4" />
            {t("continueTitle")}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-5">
            <div className="min-w-0 sm:min-w-56">
              <h2 className="text-2xl font-bold text-ink">{continueEnrollment.cohort.learning_path.title}</h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-ink/60">
                <BuildingIcon className="h-4 w-4" />
                {continueEnrollment.cohort.name} · {continueEnrollment.cohort.learning_path.organization.name}
              </p>
            </div>
            <div className="min-w-0 sm:min-w-48 flex-1">
              <div className="h-2.5 overflow-hidden rounded-full bg-mist">
                <div className="h-full rounded-full bg-navy" style={{ width: `${coveragePercent(continueEnrollment.progress)}%` }} />
              </div>
              <CompletionPreservedNote progress={continueEnrollment.progress} />
              <p className="mt-1.5 text-xs text-ink/60">
                {isCompletionPreserved(continueEnrollment.progress)
                  ? t("currentCoverage", { percent: coveragePercent(continueEnrollment.progress) })
                  : `${continueEnrollment.progress.percent}%`}{" "}
                · {t("lessons")} {continueEnrollment.progress.lessons_completed}/{continueEnrollment.progress.lessons_total}
                {" · "}{t("assignments")} {continueEnrollment.progress.assignments_approved}/{continueEnrollment.progress.assignments_total}
              </p>
              {continueEnrollment.progress.next_missing ? (
                <p className="mt-2 text-sm font-medium text-navy">
                  {t("nextMissing")}: {continueEnrollment.progress.next_missing.module_title} — {continueEnrollment.progress.next_missing.title}
                </p>
              ) : null}
            </div>
            <Link href={`/learning/${continueEnrollment.id}`} className="inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white">
              <PlayIcon className="h-4 w-4" />
              {t("continueTitle")}
            </Link>
          </div>
        </section>
      ) : null}

      {user ? (
        <section className="mt-10">
          <SectionHeader
            icon={<BookIcon className="h-5 w-5 text-navy" />}
            title={`${t("myCourses")} (${enrollments.length})`}
            href="/learning/my"
            actionLabel={t("exploreAll")}
          />
          {enrollments.length === 0 ? (
            <p className="mt-4 rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("noCourses")}</p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {enrollments.slice(0, PREVIEW).map((enrollment) => (
                <EnrollmentCard key={enrollment.id} enrollment={enrollment} />
              ))}
            </div>
          )}
        </section>
      ) : null}

      <section className="mt-10">
        <SectionHeader
          icon={<CompassIcon className="h-5 w-5 text-navy" />}
          title={t("explorePaths")}
          href="/learning/explore"
          actionLabel={t("exploreAll")}
        />
        {(organizations.length > 0 || gates.length > 0) ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {organizations.map((organization) => (
              <Link
                key={organization.id}
                href={`/learning/explore?org=${organization.id}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-navy hover:bg-navy hover:text-white"
              >
                <BuildingIcon className="h-4 w-4" />
                {organization.name}
              </Link>
            ))}
            {gates.map((gate) => (
              <Link
                key={gate}
                href={`/learning/explore?gate=${encodeURIComponent(gate)}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-navy hover:bg-navy hover:text-white"
              >
                <FlagIcon className="h-4 w-4" />
                {gateLabel(gate)}
              </Link>
            ))}
          </div>
        ) : null}
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {exploreHighlights.map((path) => (
            <PathCard
              key={path.id}
              path={path}
              enrolled={enrolledPathIds.has(path.id)}
              enrollmentId={enrollmentByPath.get(path.id)}
              canEnroll={Boolean(user)}
              onEnroll={(cohortId) => act(() => enroll(cohortId))}
            />
          ))}
        </div>
      </section>
      <section className="mt-10 rounded-[1.75rem] bg-white p-6">
        <SectionHeader icon={<SparkIcon className="h-5 w-5 text-navy" />} title={t("popularPaths")} href="/learning/explore" actionLabel={t("viewAll")} />
        <p className="mt-1 text-sm text-ink/60">{t("popularPathsSub")}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {openPaths.slice(0, 3).map((path) => (
            <PathCard key={path.id} path={path} enrolled={enrolledPathIds.has(path.id)} enrollmentId={enrollmentByPath.get(path.id)} canEnroll={Boolean(user)} onEnroll={(cohortId) => act(() => enroll(cohortId))} />
          ))}
        </div>
      </section>

      <section className="mt-10">
        <SectionHeader icon={<TagIcon className="h-5 w-5 text-navy" />} title={t("freeStarter")} href="/learning/explore" actionLabel={t("viewAll")} />
        <p className="mt-1 text-sm text-ink/60">{t("freeStarterSub")}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {freePaths.slice(0, 3).map((path) => (
            <PathCard key={path.id} path={path} enrolled={enrolledPathIds.has(path.id)} enrollmentId={enrollmentByPath.get(path.id)} canEnroll={Boolean(user)} onEnroll={(cohortId) => act(() => enroll(cohortId))} />
          ))}
        </div>
      </section>

      <section className="mt-10 rounded-[1.75rem] bg-white p-6">
        <h2 className="flex items-center gap-2 text-xl font-bold text-ink"><FlagIcon className="h-5 w-5 text-navy" />{t("stageCards")}</h2>
        <p className="mt-1 text-sm text-ink/60">{t("stageCardsSub")}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {gates.map((gate) => (
            <Link key={gate} href={`/learning/explore?gate=${encodeURIComponent(gate)}`} className="rounded-3xl bg-mist p-5 underline-offset-4 hover:underline">
              <AwardIcon className="h-6 w-6 text-navy" />
              <span className="mt-2 block font-bold text-ink">{gateLabel(gate)}</span>
              <span className="mt-1 block text-sm text-ink/60">{paths.filter((path) => path.attainable_gate === gate).length} · {t("explorePaths")}</span>
            </Link>
          ))}
        </div>
        <h3 className="mt-6 text-sm font-bold text-ink">{t("topicTiles")}</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {organizations.map((organization) => (
            <Link key={organization.id} href={`/learning/explore?org=${organization.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3.5 py-2 text-sm font-semibold text-navy underline-offset-4 hover:underline">
              <BuildingIcon className="h-4 w-4" />
              {organization.name}
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-10 grid gap-4 lg:grid-cols-2">
        <div className="rounded-[1.75rem] bg-navy p-6 text-white">
          <h2 className="flex items-center gap-2 text-xl font-bold"><ShieldIcon className="h-5 w-5" />{t("proofTitle")}</h2>
          <p className="mt-2 text-sm leading-6 text-white/85">{t("proofBody")}</p>
          <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            {[[paths.length, t("proofPaths")], [organizations.length, t("proofOrganizations")], [openCohortCount, t("proofCohorts")]].map(([value, label]) => (
              <div key={label} className="rounded-3xl bg-white/10 p-4">
                <dd className="text-xl font-bold sm:text-2xl">{value}</dd>
                <dt className="mt-1 text-xs text-white/75">{label}</dt>
              </div>
            ))}
          </dl>
        </div>
        <div className="space-y-4">
          <div className="rounded-[1.75rem] bg-white p-6">
            <h2 className="flex items-center gap-2 text-xl font-bold text-ink"><QuoteIcon className="h-5 w-5 text-navy" />{t("testimonials")}</h2>
            <p className="mt-2 text-sm leading-6 text-ink/70">{t("testimonialsComing")}</p>
          </div>
          <div className="rounded-[1.75rem] bg-white p-6">
            <h2 className="text-xl font-bold text-ink">{t("quizTitle")}</h2>
            <p className="mt-2 text-sm leading-6 text-ink/70">{t("quizBody")}</p>
            <span className="mt-3 inline-block"><ExploreLink href="/learning/explore" label={t("quizCta")} /></span>
          </div>
        </div>
      </section>
    </main>
  );
}
