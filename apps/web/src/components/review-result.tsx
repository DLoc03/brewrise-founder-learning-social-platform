"use client";

/**
 * A3 published-result display shared by the instructor queue (Xem lại /
 * history) and the learner's own assignment view: score snapshot,
 * rubric breakdown, override and re-grade reasons. Scores are private
 * learning data — never render this on a public profile.
 */
import { useTranslations } from "next-intl";
import type { SubmissionReview } from "@/lib/learning";

export function ReviewScoreBreakdown({ review }: { review: SubmissionReview }) {
  const t = useTranslations("learning");
  const hasScore = typeof review.score === "number";
  const rubric = review.rubric_scores ?? [];
  if (!hasScore && rubric.length === 0 && !review.override_reason && !review.regrade_reason) return null;
  return (
    <div className="mt-2">
      {hasScore ? (
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-2xl font-extrabold text-navy">
            {t("scoreOutOf", { score: review.score as number, max: review.max_score ?? 100 })}
          </span>
          {typeof review.passing_score === "number" ? (
            <span className="text-xs font-medium text-ink/55">
              {t("passingScoreValue", { score: review.passing_score })}
            </span>
          ) : null}
        </p>
      ) : null}
      {rubric.length > 0 ? (
        <div className="mt-2">
          <p className="text-xs font-bold uppercase tracking-wide text-ink/50">{t("scoreBreakdown")}</p>
          <ul className="mt-1 divide-y divide-navy/5">
            {rubric.map((item, index) => (
              <li key={`${item.title}-${index}`} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-sm">
                <span className="min-w-0 font-medium text-ink">
                  {item.title}
                  {item.comment ? <span className="block text-xs font-normal text-ink/60">{item.comment}</span> : null}
                </span>
                <span className="font-bold text-navy">{t("scoreOutOf", { score: item.score, max: item.max_score })}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {review.override_reason ? (
        <p className="mt-1.5 text-xs font-medium text-amber-800">
          {t("overrideReasonShown", { reason: review.override_reason })}
        </p>
      ) : null}
      {review.regrade_reason ? (
        <p className="mt-1 text-xs font-medium text-ink/65">
          {t("regradeReasonShown", { reason: review.regrade_reason })}
        </p>
      ) : null}
    </div>
  );
}
