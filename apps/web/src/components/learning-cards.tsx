"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { Enrollment, LearningPath } from "@/lib/learning";
import { withSource, type NavigationSource } from "@/lib/navigation-context";
import { ArrowRightIcon, BuildingIcon, CheckIcon, FlagIcon, LayersIcon, PlayIcon, TagIcon } from "./icons";
import { CompletionPreservedNote, coveragePercent, isCompletionPreserved } from "./progress-note";
import { ConfirmDialog, ExploreLink, btnPrimary, linkButton } from "./ui";

/** Localized display text for a gate key; raw keys never reach the screen. */
export function useGateLabel() {
  const t = useTranslations("learning");
  return (gate: string | null | undefined) =>
    gate && ["starting", "building", "founder_ready", "funded", "verified"].includes(gate)
      ? t(`gateLabel.${gate}`)
      : (gate ?? "");
}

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
      <h2 className="flex min-w-0 items-center gap-2 text-lg font-bold text-ink sm:text-xl">
        {icon}
        {title}
      </h2>
      {href && actionLabel ? <ExploreLink href={href} label={actionLabel} /> : null}
    </div>
  );
}

export function EnrollmentCard({ enrollment, source }: { enrollment: Enrollment; source?: NavigationSource }) {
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
        <div className="h-full rounded-full bg-navy" style={{ width: `${coveragePercent(enrollment.progress)}%` }} />
      </div>
      <CompletionPreservedNote progress={enrollment.progress} className="mt-1.5 text-xs font-medium text-teal-brand" />
      <p className="mt-1.5 text-xs text-ink/60">
        {isCompletionPreserved(enrollment.progress)
          ? t("currentCoverage", { percent: coveragePercent(enrollment.progress) })
          : `${enrollment.progress.percent}%`}{" "}
        · {t("lessons")} {enrollment.progress.lessons_completed}/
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
        href={withSource(`/learning/${enrollment.id}`, source)}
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
  enrollmentId,
  canEnroll,
  onEnroll,
  source,
}: {
  path: LearningPath;
  enrolled?: boolean;
  enrollmentId?: number;
  canEnroll: boolean;
  onEnroll?: (cohortId: number) => void;
  source?: NavigationSource;
}) {
  const t = useTranslations("learning");
  const gateLabel = useGateLabel();
  const [confirmCohort, setConfirmCohort] = useState<{ id: number; name: string } | null>(null);
  const openCohort = path.cohorts?.find((cohort) => cohort.status === "open");
  const paid = typeof path.price_amount === "number" && path.price_amount > 0;
  return (
    <article className="flex flex-col rounded-[1.75rem] bg-white p-5">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-brand">
        <BuildingIcon className="h-4 w-4" />
        {path.organization.name}
      </p>
      <h3 className="mt-2 text-lg font-bold text-ink">
        <Link href={withSource(`/learning/path/${path.id}`, source)} className="underline-offset-4 hover:underline">
          {path.title}
        </Link>
      </h3>
      <p className="mt-1 flex-1 text-sm leading-6 text-ink/70">{path.summary}</p>
      <p className="mt-3 flex items-center gap-1.5 text-sm text-ink/60">
        <LayersIcon className="h-4 w-4 text-navy" />
        {path.modules_count ?? path.modules?.length ?? 0} {t("modules")}
      </p>
      {path.attainable_gate ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-navy">
          <FlagIcon className="h-4 w-4" />
          {t("attainableGate")}: {gateLabel(path.attainable_gate)}
        </p>
      ) : null}
      <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink/60">
        <TagIcon className="h-4 w-4 text-navy" />
        {path.purchased
          ? t("purchased")
          : paid
            ? `${t("priceSlot")}: ${path.price_amount} ${path.price_currency ?? ""} · ${t("paidComing")}`
            : t("free")}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {enrolled ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-teal-brand">
              <CheckIcon className="h-3.5 w-3.5" />
              {t("alreadyEnrolled")}
            </span>
            {enrollmentId ? (
              <Link href={withSource(`/learning/${enrollmentId}`, source)} className={btnPrimary}>
                <PlayIcon className="h-4 w-4" />
                {t("enterCourse")}
              </Link>
            ) : null}
          </>
        ) : openCohort && canEnroll && !paid ? (
          <button type="button" onClick={() => setConfirmCohort(openCohort)} className={btnPrimary}>
            <PlayIcon className="h-4 w-4" />
            {t("quickEnroll")}
          </button>
        ) : null}
        <Link href={withSource(`/learning/path/${path.id}`, source)} className={linkButton}>
          {t("viewDetails")}
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
        {!openCohort ? (
          <span className="rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-ink/60">{t("cohortClosed")}</span>
        ) : null}
      </div>
      <ConfirmDialog
        open={Boolean(confirmCohort)}
        title={t("confirmEnrollTitle")}
        confirmLabel={t("confirm")}
        cancelLabel={t("cancel")}
        onCancel={() => setConfirmCohort(null)}
        onConfirm={() => {
          if (confirmCohort) onEnroll?.(confirmCohort.id);
          setConfirmCohort(null);
        }}
      >
        {confirmCohort
          ? t("confirmEnrollBody", {
              cohort: confirmCohort.name,
              organization: path.organization.name,
              gate: gateLabel(path.attainable_gate),
            })
          : null}
      </ConfirmDialog>
    </article>
  );
}
