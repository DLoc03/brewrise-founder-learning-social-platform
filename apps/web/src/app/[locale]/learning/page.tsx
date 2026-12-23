"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { BookIcon, BuildingIcon, CompassIcon, FlagIcon, GraduationIcon, PlayIcon } from "@/components/icons";
import { EnrollmentCard, PathCard, SectionHeader } from "@/components/learning-cards";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import { enroll, fetchMyLearning, fetchPaths, type Enrollment, type LearningPath } from "@/lib/learning";

const PREVIEW = 3;

export default function LearningHubPage() {
  const t = useTranslations("learning");
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    const [me, publicPaths] = await Promise.all([fetchMe(), fetchPaths()]);
    setUser(me);
    setPaths(publicPaths);
    if (me) setEnrollments(await fetchMyLearning());
    setLoaded(true);
  }, []);

  useEffect(() => {
    refresh().catch(() => setLoaded(true));
  }, [refresh]);

  const continueEnrollment = enrollments.find((item) => !item.progress.completed) ?? null;
  const enrolledPathIds = new Set(enrollments.map((item) => item.cohort.learning_path.id));
  const exploreHighlights = paths.filter((path) => !enrolledPathIds.has(path.id)).slice(0, PREVIEW);
  const organizations = [...new Map(paths.map((path) => [path.organization.id, path.organization])).values()];
  const gates = [...new Set(paths.map((path) => path.attainable_gate).filter(Boolean))] as string[];

  async function act(action: () => Promise<void>, done: string) {
    try {
      await action();
      setMessage(done);
      await refresh();
    } catch {
      setMessage(t("error"));
    }
  }

  if (!loaded) return <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6"><p className="text-ink/60">{t("loading")}</p></main>;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="flex items-center gap-3 text-3xl font-bold text-ink">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white"><GraduationIcon className="h-6 w-6" /></span>
        {t("title")}
      </h1>
      <p className="mt-2 text-sm text-ink/60">{t("hubSubtitle")}</p>
      {message ? <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm font-medium text-teal-brand">{message}</p> : null}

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
            <div className="min-w-56">
              <h2 className="text-2xl font-bold text-ink">{continueEnrollment.cohort.learning_path.title}</h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-ink/60">
                <BuildingIcon className="h-4 w-4" />
                {continueEnrollment.cohort.name} · {continueEnrollment.cohort.learning_path.organization.name}
              </p>
            </div>
            <div className="min-w-48 flex-1">
              <div className="h-2.5 overflow-hidden rounded-full bg-mist">
                <div className="h-full rounded-full bg-navy" style={{ width: `${continueEnrollment.progress.percent}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-ink/60">
                {continueEnrollment.progress.percent}% · {t("lessons")} {continueEnrollment.progress.lessons_completed}/{continueEnrollment.progress.lessons_total}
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
                {gate}
              </Link>
            ))}
          </div>
        ) : null}
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {exploreHighlights.map((path) => (
            <PathCard
              key={path.id}
              path={path}
              canEnroll={Boolean(user)}
              onEnroll={(cohortId) => act(() => enroll(cohortId), t("enrolled"))}
            />
          ))}
        </div>
      </section>
    </main>
  );
}
