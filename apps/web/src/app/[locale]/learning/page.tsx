"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowRightIcon, BookIcon, BuildingIcon, CheckIcon, CompassIcon, FlagIcon, GraduationIcon, LayersIcon, PlayIcon, SearchIcon } from "@/components/icons";
import { fetchMe, switchContext, type CurrentUser } from "@/lib/auth";
import {
  enroll,
  fetchInstructorQueue,
  fetchMyLearning,
  fetchPaths,
  reviewSubmission,
  type Enrollment,
  type LearningPath,
  type Submission,
} from "@/lib/learning";

export default function LearningHubPage() {
  const t = useTranslations("learning");
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [paths, setPaths] = useState<LearningPath[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [queue, setQueue] = useState<Submission[] | null>(null);
  const [feedback, setFeedback] = useState<Record<number, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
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

  const instructorMemberships = user?.organization_memberships.filter((item) => item.membership_role === "instructor") ?? [];
  const continueEnrollment = enrollments.find((item) => !item.progress.completed) ?? null;
  const enrolledPathIds = new Set(enrollments.map((item) => item.cohort.learning_path.id));
  const needle = query.trim().toLowerCase();
  const explorePaths = paths.filter(
    (path) => !enrolledPathIds.has(path.id) && (!needle || `${path.title} ${path.organization.name}`.toLowerCase().includes(needle)),
  );

  async function act(action: () => Promise<void>, done: string) {
    try {
      await action();
      setMessage(done);
      await refresh();
    } catch {
      setMessage(t("error"));
    }
  }

  async function openQueue(organizationId: number) {
    try {
      await switchContext({ type: "organization", organization_id: organizationId, membership_role: "instructor" });
      setQueue(await fetchInstructorQueue());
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
        <section className="mt-8">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
            <BookIcon className="h-5 w-5 text-navy" />
            {t("myCourses")} ({enrollments.length})
          </h2>
          {enrollments.length === 0 ? (
            <p className="mt-3 rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("noCourses")}</p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {enrollments.map((enrollment) => (
                <article key={enrollment.id} className="flex flex-col rounded-[1.75rem] bg-white p-5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
                    <BuildingIcon className="h-4 w-4" />
                    {enrollment.cohort.name} · {enrollment.cohort.learning_path.organization.name}
                  </p>
                  <h3 className="mt-2 text-lg font-bold text-ink">{enrollment.cohort.learning_path.title}</h3>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-mist">
                    <div className="h-full rounded-full bg-navy" style={{ width: `${enrollment.progress.percent}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs text-ink/60">
                    {enrollment.progress.percent}% · {t("lessons")} {enrollment.progress.lessons_completed}/{enrollment.progress.lessons_total}
                    {" · "}{t("assignments")} {enrollment.progress.assignments_approved}/{enrollment.progress.assignments_total}
                  </p>
                  <p className="mt-2 flex-1 text-sm text-ink/70">
                    {enrollment.progress.completed
                      ? t("pathCompleted")
                      : enrollment.progress.next_missing
                        ? `${t("nextMissing")}: ${enrollment.progress.next_missing.module_title} — ${enrollment.progress.next_missing.title}`
                        : ""}
                  </p>
                  <Link href={`/learning/${enrollment.id}`} className="mt-4 inline-flex w-fit items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
                    {enrollment.progress.completed ? <CheckIcon className="h-4 w-4" /> : <ArrowRightIcon className="h-4 w-4" />}
                    {enrollment.progress.completed ? t("reviewCourse") : t("enterCourse")}
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
            <CompassIcon className="h-5 w-5 text-navy" />
            {t("explorePaths")}
          </h2>
          <label className="flex items-center gap-2 rounded-full bg-white px-3.5 py-2.5 text-ink/50">
            <SearchIcon className="h-4 w-4 shrink-0" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchPathsPlaceholder")} className="w-56 bg-transparent text-sm text-ink outline-none placeholder:text-ink/45" />
          </label>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {explorePaths.map((path) => (
            <article key={path.id} className="flex flex-col rounded-[1.75rem] bg-white p-5">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
                <BuildingIcon className="h-4 w-4" />
                {path.organization.name}
              </p>
              <h3 className="mt-2 text-lg font-bold text-ink">{path.title}</h3>
              <p className="mt-1 flex-1 text-sm leading-6 text-ink/70">{path.summary}</p>
              <p className="mt-3 flex items-center gap-1.5 text-sm text-ink/60">
                <LayersIcon className="h-4 w-4 text-navy" />
                {path.modules_count ?? path.modules?.length ?? 0} {t("modules")}
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-navy">
                <FlagIcon className="h-4 w-4" />
                {t("attainableGate")}: {path.attainable_gate}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {path.cohorts?.map((cohort) =>
                  cohort.status === "open" && user ? (
                    <button key={cohort.id} type="button" onClick={() => act(() => enroll(cohort.id), t("enrolled"))} className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
                      <PlayIcon className="h-4 w-4" />
                      {t("enroll")}: {cohort.name}
                    </button>
                  ) : (
                    <span key={cohort.id} className="rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-ink/60">
                      {cohort.name} · {cohort.status === "open" ? t("cohortOpen") : t("cohortClosed")}
                    </span>
                  ),
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {instructorMemberships.length > 0 ? (
        <section className="mt-8 rounded-[1.75rem] bg-white p-6">
          <h2 className="text-xl font-bold text-navy">{t("instructorQueue")}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {instructorMemberships.map((membership) => (
              <button key={membership.id} type="button" onClick={() => openQueue(membership.organization_id)} className="inline-flex items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy">
                <BuildingIcon className="h-4 w-4" />
                {membership.organization.name}
              </button>
            ))}
          </div>
          {queue !== null ? (
            queue.length === 0 ? (
              <p className="mt-4 text-sm text-ink/60">{t("queueEmpty")}</p>
            ) : (
              <div className="mt-4 space-y-4">
                {queue.map((submission) => (
                  <article key={submission.id} className="rounded-3xl bg-mist p-5">
                    <h3 className="font-bold text-ink">{submission.assignment?.title} · v{submission.version}</h3>
                    <p className="text-xs text-ink/60">{submission.user?.name} · {submission.user?.email}</p>
                    <p className="mt-2 text-sm leading-6 text-ink/80">{submission.content}</p>
                    <textarea value={feedback[submission.id] ?? ""} onChange={(event) => setFeedback((current) => ({ ...current, [submission.id]: event.target.value }))} placeholder={t("feedbackPlaceholder")} rows={2} className="mt-3 w-full rounded-2xl bg-white p-3 text-sm text-ink outline-none ring-navy/20 focus:ring-2" />
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => act(async () => { await reviewSubmission(submission.id, "approved", feedback[submission.id] ?? ""); setQueue((current) => current?.filter((item) => item.id !== submission.id) ?? null); }, t("reviewed"))} className="inline-flex items-center gap-1.5 rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white">
                        <CheckIcon className="h-4 w-4" />
                        {t("approve")}
                      </button>
                      <button type="button" onClick={() => act(async () => { await reviewSubmission(submission.id, "revision_requested", feedback[submission.id] ?? ""); setQueue((current) => current?.filter((item) => item.id !== submission.id) ?? null); }, t("reviewed"))} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy">
                        {t("requestRevision")}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
