"use client";

/**
 * A3 class gradebook (Bảng điểm tab): learners x assignments with the
 * latest effective score/status, learner search, status filter, and a
 * per-learner average over scored results. Scores are private learning
 * data; organization admins read view-only (can_grade=false).
 */
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { fetchClassGradebook, type Gradebook } from "@/lib/learning";
import { SearchIcon } from "./icons";
import { instructorCard } from "./instructor-assignments";
import { Select } from "./ui";

type StatusFilter = "" | "approved" | "revision_requested" | "pending" | "not_submitted";

function resultStatus(status: string | undefined): Exclude<StatusFilter, ""> {
  if (status === "approved") return "approved";
  if (status === "revision_requested") return "revision_requested";
  if (status === "submitted" || status === "pending") return "pending";
  return "not_submitted";
}

export function InstructorGradebook({ classId }: { classId: number }) {
  const t = useTranslations("learning");
  const [data, setData] = useState<Gradebook | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setLoadError(false);
    fetchClassGradebook(classId)
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [classId]);

  const learners = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.learners ?? []).filter((learner) => {
      if (query && !`${learner.name} ${learner.email}`.toLowerCase().includes(query)) return false;
      if (!statusFilter) return true;
      return (data?.assignments ?? []).some(
        (assignment) => resultStatus(learner.results?.[String(assignment.id)]?.status) === statusFilter,
      );
    });
  }, [data, search, statusFilter]);

  if (loadError) {
    return (
      <div className={`${instructorCard} mt-4 px-5 py-6 text-center`}>
        <p className="text-sm font-medium text-ink/70">{t("gradebookLoadError")}</p>
        <button
          type="button"
          onClick={() => {
            setLoadError(false);
            fetchClassGradebook(classId).then(setData).catch(() => setLoadError(true));
          }}
          className="mt-3 min-h-11 cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
        >
          {t("retry")}
        </button>
      </div>
    );
  }
  if (!data) {
    return <div className={`${instructorCard} mt-4 h-48 animate-pulse`} aria-busy="true" />;
  }

  const statusLabel: Record<Exclude<StatusFilter, "">, string> = {
    approved: t("status.approved"),
    revision_requested: t("status.revision_requested"),
    pending: t("gradebookPending"),
    not_submitted: t("gradebookNotSubmitted"),
  };

  return (
    <section className={`${instructorCard} mt-4 p-5 sm:p-6`} aria-label={t("gradebookTitle")}>
      <h3 className="text-base font-bold text-navy">{t("gradebookTitle")}</h3>
      <p className="mt-1 text-sm text-ink/60">{t("gradebookHint")}</p>
      {!data.can_grade ? (
        <p className="mt-2">
          <span className="rounded-full bg-mist px-3 py-1 text-xs font-bold text-navy">{t("workspaceViewOnly")}</span>
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-52 flex-1 sm:max-w-72">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("gradebookSearch")}
            aria-label={t("gradebookSearch")}
            className="min-h-11 w-full rounded-full border border-navy/15 bg-white py-2.5 pl-10 pr-4 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2"
          />
        </label>
        <Select
          value={statusFilter}
          ariaLabel={t("gradebookFilterStatus")}
          onChange={(value) => setStatusFilter(value as StatusFilter)}
          options={[
            { value: "", label: t("gradebookAllStatuses") },
            { value: "approved", label: statusLabel.approved },
            { value: "revision_requested", label: statusLabel.revision_requested },
            { value: "pending", label: statusLabel.pending },
            { value: "not_submitted", label: statusLabel.not_submitted },
          ]}
        />
      </div>

      {data.learners.length === 0 || data.assignments.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-mist px-4 py-4 text-sm text-ink/65">{t("gradebookEmpty")}</p>
      ) : learners.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-mist px-4 py-4 text-sm text-ink/65">{t("gradebookNoMatch")}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-ink/45">
                <th className="px-3 py-2 font-semibold">{t("colLearner")}</th>
                {data.assignments.map((assignment) => (
                  <th key={assignment.id} className="px-3 py-2 font-semibold">
                    {assignment.title}
                    {assignment.grading_mode === "score" && typeof assignment.passing_score === "number" ? (
                      <span className="block normal-case tracking-normal text-ink/40">
                        {t("passingScoreValue", { score: assignment.passing_score })}
                      </span>
                    ) : null}
                  </th>
                ))}
                <th className="px-3 py-2 font-semibold">{t("gradebookAverage")}</th>
              </tr>
            </thead>
            <tbody>
              {learners.map((learner) => {
                const scored = data.assignments
                  .map((assignment) => learner.results?.[String(assignment.id)]?.score)
                  .filter((score): score is number => typeof score === "number");
                const average =
                  scored.length > 0 ? Math.round((scored.reduce((sum, score) => sum + score, 0) / scored.length) * 10) / 10 : null;
                return (
                  <tr key={learner.enrollment_id} className="border-t border-navy/5">
                    <td className="px-3 py-3">
                      <span className="block font-semibold text-ink">{learner.name}</span>
                      <span className="block text-xs text-ink/50">{learner.email}</span>
                    </td>
                    {data.assignments.map((assignment) => {
                      const result = learner.results?.[String(assignment.id)];
                      const status = resultStatus(result?.status);
                      return (
                        <td key={assignment.id} className="px-3 py-3">
                          {typeof result?.score === "number" ? (
                            <span className="block font-bold text-navy">
                              {t("scoreOutOf", { score: result.score, max: result.max_score ?? 100 })}
                            </span>
                          ) : null}
                          <span
                            className={`mt-0.5 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              status === "approved"
                                ? "bg-teal-brand/10 text-teal-brand"
                                : status === "revision_requested"
                                  ? "bg-amber-brand/20 text-amber-800"
                                  : "bg-mist text-ink/55"
                            }`}
                          >
                            {statusLabel[status]}
                          </span>
                          {(result?.attempts ?? 0) > 0 ? (
                            <span className="block text-xs text-ink/50">
                              {t("gradebookAttempts", { count: result?.attempts ?? 0 })}
                            </span>
                          ) : null}
                        </td>
                      );
                    })}
                    <td className="px-3 py-3 font-bold text-ink">
                      {average === null ? "—" : t("scoreOutOf", { score: average, max: 100 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
