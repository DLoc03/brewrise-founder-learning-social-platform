"use client";

/**
 * A3 completion integrity display: a recognized completion stays
 * "Đã hoàn thành" even when new required content drops current
 * curriculum coverage below 100%. Never show the bare current percent
 * alone next to a completed state (the old "Đã hoàn thành — 92%").
 */
import { useTranslations } from "next-intl";
import type { Progress } from "@/lib/learning";

export type ProgressLike = Pick<
  Progress,
  "percent" | "completed" | "completion_preserved" | "new_required_count" | "current_percent"
>;

/** Percent that describes today's curriculum coverage. */
export function coveragePercent(progress: ProgressLike): number {
  const value = progress.current_percent ?? progress.percent;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function isCompletionPreserved(progress: ProgressLike): boolean {
  return Boolean(progress.completion_preserved);
}

/** One-line explanation; renders nothing unless completion is preserved. */
export function CompletionPreservedNote({
  progress,
  className = "mt-1 text-xs font-medium text-teal-brand",
}: {
  progress: ProgressLike;
  className?: string;
}) {
  const t = useTranslations("learning");
  if (!isCompletionPreserved(progress)) return null;
  const percent = coveragePercent(progress);
  const count = progress.new_required_count ?? 0;
  return (
    <p className={className}>
      <span className="font-bold">{t("completionPreservedTitle")}</span>
      {" · "}
      {count > 0
        ? t("completionPreservedNote", { percent, count })
        : t("completionPreservedNoteNoNew", { percent })}
    </p>
  );
}
