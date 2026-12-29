"use client";

/**
 * A3 grading configuration shared by assignment detail (settings tab)
 * and the new-assignment form: grading mode, passing score, and the
 * optional rubric editor (criteria must sum to 100). The rubric is
 * optional but recommended so learners understand their score.
 */
import { useTranslations } from "next-intl";
import {
  GRADING_MAX_SCORE,
  gradingModeOf,
  passingScoreOf,
  rubricOf,
  rubricSum,
  type GradingConfig,
  type GradingMode,
  type RubricCriterion,
} from "@/lib/learning";
import { FieldError, inputErrorRing } from "./feedback";
import { Select } from "./ui";

export type RubricCriterionForm = { title: string; description: string; maxScore: string };
export type GradingConfigForm = {
  gradingMode: GradingMode;
  passingScore: string;
  rubric: RubricCriterionForm[];
};

export function gradingConfigFromAssignment(assignment: GradingConfig | null | undefined): GradingConfigForm {
  return {
    gradingMode: gradingModeOf(assignment),
    passingScore: String(passingScoreOf(assignment)),
    rubric: rubricOf(assignment).map((item) => ({
      title: item.title,
      description: item.description ?? "",
      maxScore: String(item.max_score),
    })),
  };
}

export function emptyGradingConfig(): GradingConfigForm {
  return { gradingMode: "pass_fail", passingScore: "50", rubric: [] };
}

type Translate = (key: string, values?: Record<string, string | number>) => string;

/** Field-specific validation; keys match the API field names. */
export function validateGradingConfig(value: GradingConfigForm, tv: Translate): Record<string, string> {
  const errors: Record<string, string> = {};
  if (value.gradingMode !== "score") return errors;
  const passing = Number(value.passingScore);
  if (!value.passingScore.trim() || !Number.isInteger(passing) || passing < 0 || passing > GRADING_MAX_SCORE) {
    errors.passing_score = tv("passingScoreInvalid");
  }
  if (value.rubric.length > 0) {
    let sum = 0;
    value.rubric.forEach((criterion, index) => {
      if (!criterion.title.trim()) errors[`rubric_title_${index}`] = tv("rubricCriterionTitleRequired");
      const max = Number(criterion.maxScore);
      if (!criterion.maxScore.trim() || !Number.isFinite(max) || max <= 0) {
        errors[`rubric_max_${index}`] = tv("rubricCriterionMaxInvalid");
      } else {
        sum += max;
      }
    });
    if (!Object.keys(errors).some((key) => key.startsWith("rubric_")) && sum !== GRADING_MAX_SCORE) {
      errors.rubric = tv("rubricSumInvalid", { sum });
    }
  }
  return errors;
}

export function gradingConfigPayload(value: GradingConfigForm): {
  grading_mode: GradingMode;
  max_score: number;
  passing_score: number | null;
  rubric: RubricCriterion[] | null;
} {
  if (value.gradingMode !== "score") {
    return { grading_mode: "pass_fail", max_score: GRADING_MAX_SCORE, passing_score: null, rubric: null };
  }
  return {
    grading_mode: "score",
    max_score: GRADING_MAX_SCORE,
    passing_score: Number(value.passingScore),
    rubric:
      value.rubric.length > 0
        ? value.rubric.map((criterion) => ({
            title: criterion.title.trim(),
            description: criterion.description.trim() || null,
            max_score: Number(criterion.maxScore),
          }))
        : null,
  };
}

const inputClass =
  "w-full rounded-2xl border border-navy/15 bg-white px-4 py-2.5 text-sm text-ink outline-none placeholder:text-ink/45 focus:border-navy focus:ring-2 focus:ring-navy/20 disabled:cursor-not-allowed disabled:bg-mist disabled:text-ink/55";

export function GradingConfigFields({
  value,
  onChange,
  errors,
  disabled = false,
  idPrefix,
}: {
  value: GradingConfigForm;
  onChange: (next: GradingConfigForm) => void;
  errors: Record<string, string | null | undefined>;
  disabled?: boolean;
  idPrefix: string;
}) {
  const t = useTranslations("learning");
  const sum = rubricSum(
    value.rubric.map((criterion) => ({ title: criterion.title, max_score: Number(criterion.maxScore) || 0 })),
  );

  function updateCriterion(index: number, patch: Partial<RubricCriterionForm>) {
    onChange({
      ...value,
      rubric: value.rubric.map((criterion, i) => (i === index ? { ...criterion, ...patch } : criterion)),
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <span className="text-sm font-semibold text-ink">{t("gradingModeLabel")}</span>
          <div className="mt-2">
            {disabled ? (
              <p className="rounded-2xl bg-mist px-4 py-2.5 text-sm font-semibold text-ink/70">
                {value.gradingMode === "score" ? t("gradingModeScore") : t("gradingModePassFail")}
              </p>
            ) : (
              <Select
                value={value.gradingMode}
                ariaLabel={t("gradingModeLabel")}
                onChange={(next) => onChange({ ...value, gradingMode: next as GradingMode })}
                options={[
                  { value: "pass_fail", label: t("gradingModePassFail") },
                  { value: "score", label: t("gradingModeScore") },
                ]}
              />
            )}
          </div>
          <p className="mt-1.5 text-xs leading-5 text-ink/55">{t("gradingModeHint")}</p>
          <FieldError id={`${idPrefix}-grading-mode-error`} message={errors.grading_mode} />
        </div>
        {value.gradingMode === "score" ? (
          <div>
            <label htmlFor={`${idPrefix}-passing-score`} className="text-sm font-semibold text-ink">
              {t("passingScoreLabel")}
            </label>
            <input
              id={`${idPrefix}-passing-score`}
              type="number"
              min={0}
              max={GRADING_MAX_SCORE}
              value={value.passingScore}
              disabled={disabled}
              onChange={(event) => onChange({ ...value, passingScore: event.target.value })}
              aria-invalid={Boolean(errors.passing_score)}
              aria-describedby={`${idPrefix}-passing-score-error`}
              className={`mt-2 ${inputClass} ${errors.passing_score ? inputErrorRing : ""}`}
            />
            <FieldError id={`${idPrefix}-passing-score-error`} message={errors.passing_score} />
            <p className="text-xs text-ink/55">{t("passingScoreHint")}</p>
          </div>
        ) : null}
      </div>

      {value.gradingMode === "score" ? (
        <fieldset disabled={disabled}>
          <legend className="text-sm font-semibold text-ink">{t("rubricLabel")}</legend>
          <p className="mt-1 text-xs leading-5 text-ink/55">{t("rubricRecommend")}</p>
          {value.rubric.length > 0 ? (
            <div className="mt-3 space-y-3">
              {value.rubric.map((criterion, index) => {
                const titleError = errors[`rubric_title_${index}`] ?? errors[`rubric.${index}.title`];
                const maxError = errors[`rubric_max_${index}`] ?? errors[`rubric.${index}.max_score`];
                return (
                  <div key={index} className="rounded-2xl bg-mist p-4">
                    <div className="grid gap-3 sm:grid-cols-[1fr_8rem_auto] sm:items-start">
                      <div>
                        <label htmlFor={`${idPrefix}-rubric-title-${index}`} className="text-sm font-semibold text-ink">
                          {t("rubricCriterionTitle")}
                        </label>
                        <input
                          id={`${idPrefix}-rubric-title-${index}`}
                          value={criterion.title}
                          onChange={(event) => updateCriterion(index, { title: event.target.value })}
                          placeholder={t("rubricCriterionTitlePlaceholder")}
                          aria-invalid={Boolean(titleError)}
                          aria-describedby={`${idPrefix}-rubric-title-${index}-error`}
                          className={`mt-1.5 ${inputClass} ${titleError ? inputErrorRing : ""}`}
                        />
                        <FieldError id={`${idPrefix}-rubric-title-${index}-error`} message={titleError} />
                      </div>
                      <div>
                        <label htmlFor={`${idPrefix}-rubric-max-${index}`} className="text-sm font-semibold text-ink">
                          {t("rubricCriterionMax")}
                        </label>
                        <input
                          id={`${idPrefix}-rubric-max-${index}`}
                          type="number"
                          min={1}
                          max={GRADING_MAX_SCORE}
                          value={criterion.maxScore}
                          onChange={(event) => updateCriterion(index, { maxScore: event.target.value })}
                          aria-invalid={Boolean(maxError)}
                          aria-describedby={`${idPrefix}-rubric-max-${index}-error`}
                          className={`mt-1.5 ${inputClass} ${maxError ? inputErrorRing : ""}`}
                        />
                        <FieldError id={`${idPrefix}-rubric-max-${index}-error`} message={maxError} />
                      </div>
                      <button
                        type="button"
                        onClick={() => onChange({ ...value, rubric: value.rubric.filter((_, i) => i !== index) })}
                        className="min-h-11 cursor-pointer rounded-full bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 sm:mt-7"
                      >
                        {t("rubricRemoveCriterion")}
                      </button>
                    </div>
                    <div className="mt-3">
                      <label htmlFor={`${idPrefix}-rubric-desc-${index}`} className="text-sm font-semibold text-ink">
                        {t("rubricCriterionDescription")}
                      </label>
                      <input
                        id={`${idPrefix}-rubric-desc-${index}`}
                        value={criterion.description}
                        onChange={(event) => updateCriterion(index, { description: event.target.value })}
                        placeholder={t("rubricCriterionDescriptionPlaceholder")}
                        className={`mt-1.5 ${inputClass}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onChange({ ...value, rubric: [...value.rubric, { title: "", description: "", maxScore: "" }] })
              }
              className="min-h-11 cursor-pointer rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy hover:bg-navy/10"
            >
              {t("rubricAddCriterion")}
            </button>
            {value.rubric.length > 0 ? (
              <span className={`text-sm font-bold ${sum === GRADING_MAX_SCORE ? "text-teal-brand" : "text-amber-800"}`}>
                {t("rubricSumLabel", { sum })}
              </span>
            ) : null}
          </div>
          <FieldError id={`${idPrefix}-rubric-error`} message={errors.rubric} />
        </fieldset>
      ) : null}
    </div>
  );
}
