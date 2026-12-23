"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { Enrollment, LearningPath } from "@/lib/learning";
import { ArrowRightIcon, BuildingIcon, CheckIcon, FlagIcon, LayersIcon, PlayIcon } from "./icons";

/** Coursera-style section row: title left, Explore + arrow at far right. */
export function SectionHeader({
  icon,
  title,
  href,
  actionLabel,
}: {
  icon: ReactNode;
  title: string;
  href?: string;
  actionLabel?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
        {icon}
        {title}
      </h2>
      {href && actionLabel ? (
        <Link
          href={href}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-navy hover:text-white"
        >
          {actionLabel}
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      ) : null}
    </div>
  );
}

export function EnrollmentCard({ enrollment }: { enrollment: Enrollment }) {
  const t = useTranslations("learning");
  const path = enrollment.cohort.learning_path;
  return (
    <article className="flex flex-col rounded-[1.75rem] bg-white p-5">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
        <BuildingIcon className="h-4 w-4" />
        {enrollment.cohort.name} · {path.organization.name}
      </p>
      <h3 className="mt-2 text-lg font-bold text-ink">{path.title}</h3>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-mist">
        <div className="h-full rounded-full bg-navy" style={{ width: `${enrollment.progress.percent}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-ink/60">
        {enrollment.progress.percent}% · {t("lessons")} {enrollment.progress.lessons_completed}/
        {enrollment.progress.lessons_total}
        {" · "}
        {t("assignments")} {enrollment.progress.assignments_approved}/{enrollment.progress.assignments_total}
      </p>
      <p className="mt-2 flex-1 text-sm text-ink/70">
        {enrollment.progress.completed
          ? t("pathCompleted")
          : enrollment.progress.next_missing
            ? `${t("nextMissing")}: ${enrollment.progress.next_missing.module_title} — ${enrollment.progress.next_missing.title}`
            : ""}
      </p>
      <Link
        href={`/learning/${enrollment.id}`}
        className="mt-4 inline-flex w-fit items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
      >
        {enrollment.progress.completed ? <CheckIcon className="h-4 w-4" /> : <ArrowRightIcon className="h-4 w-4" />}
        {enrollment.progress.completed ? t("reviewCourse") : t("enterCourse")}
      </Link>
    </article>
  );
}

export function PathCard({
  path,
  enrolled,
  canEnroll,
  onEnroll,
}: {
  path: LearningPath;
  enrolled?: boolean;
  canEnroll: boolean;
  onEnroll?: (cohortId: number) => void;
}) {
  const t = useTranslations("learning");
  return (
    <article className="flex flex-col rounded-[1.75rem] bg-white p-5">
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
      {path.attainable_gate ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-navy">
          <FlagIcon className="h-4 w-4" />
          {t("attainableGate")}: {path.attainable_gate}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {enrolled ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-teal-brand">
            <CheckIcon className="h-3.5 w-3.5" />
            {t("alreadyEnrolled")}
          </span>
        ) : null}
        {path.cohorts?.map((cohort) =>
          cohort.status === "open" && canEnroll && !enrolled ? (
            <button
              key={cohort.id}
              type="button"
              onClick={() => onEnroll?.(cohort.id)}
              className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
            >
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
  );
}
