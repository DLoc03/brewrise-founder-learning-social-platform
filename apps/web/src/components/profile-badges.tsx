"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { isTrustLabel, type ProfileBadge } from "@/lib/profile";
import { AwardIcon, CheckIcon, ShieldIcon } from "./icons";
import { TrustChip } from "./trust-chip";
import { btnOutline, linkButton } from "./ui";

/**
 * Badge grid with a provenance dialog: every badge opens to the evidence
 * behind it — evidence title, its trust label, and who confirmed it.
 * Trust wording reuses projects.trust; raw codes/kinds never render.
 */
export function ProfileBadges({
  badges,
  locale,
}: {
  badges: ProfileBadge[];
  locale: string;
}) {
  const t = useTranslations("profile");
  const trust = useTranslations("projects");
  const [selected, setSelected] = useState<ProfileBadge | null>(null);

  useEffect(() => {
    if (!selected) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelected(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected]);

  const trustLabel = (value: string | null) =>
    isTrustLabel(value) ? trust(`trust.${value}`) : "";
  const formatDate = (value: string | null) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
  };

  if (badges.length === 0) {
    return <p className="mt-3 text-sm text-ink/60">{t("badgesEmpty")}</p>;
  }

  return (
    <>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {badges.map((badge) => {
          const awarded = formatDate(badge.awarded_at);
          return (
            <article key={badge.id} className="flex flex-col rounded-3xl bg-mist p-5">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white">
                <AwardIcon className="h-6 w-6" />
              </span>
              <h3 className="mt-3 font-bold text-ink">{badge.title}</h3>
              {badge.description ? (
                <p className="mt-1 flex-1 text-sm leading-6 text-ink/70">{badge.description}</p>
              ) : (
                <span className="flex-1" />
              )}
              <p className="mt-3 flex flex-wrap items-center gap-2">
                <TrustChip
                  trustLabel={badge.trust_label}
                  label={trustLabel(badge.trust_label)}
                />
                {awarded ? (
                  <span className="text-xs text-ink/55">{t("awardedOn", { date: awarded })}</span>
                ) : null}
              </p>
              <button
                type="button"
                onClick={() => setSelected(badge)}
                className={`${linkButton} mt-3 w-fit`}
                aria-haspopup="dialog"
              >
                <ShieldIcon className="h-4 w-4" />
                {t("viewEvidence")}
              </button>
            </article>
          );
        })}
      </div>

      {selected ? (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-ink/40 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${t("badgeDetail")}: ${selected.title}`}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-[1.75rem] bg-white p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-brand">
              {t("badgeDetail")}
            </p>
            <h3 className="mt-1 flex items-center gap-2 text-xl font-bold text-ink">
              <AwardIcon className="h-6 w-6 shrink-0 text-navy" />
              {selected.title}
            </h3>
            {selected.description ? (
              <p className="mt-2 text-sm leading-6 text-ink/70">{selected.description}</p>
            ) : null}
            <p className="mt-3 flex flex-wrap items-center gap-2">
              <TrustChip
                trustLabel={selected.trust_label}
                label={trustLabel(selected.trust_label)}
              />
              {formatDate(selected.awarded_at) ? (
                <span className="text-xs text-ink/55">
                  {t("awardedOn", { date: formatDate(selected.awarded_at)! })}
                </span>
              ) : null}
            </p>

            <h4 className="mt-6 text-sm font-bold uppercase tracking-wide text-navy">
              {t("evidence")}
            </h4>
            {selected.evidence ? (
              <div className="mt-2 rounded-3xl bg-mist p-4">
                <p className="text-sm font-semibold text-ink">{selected.evidence.title}</p>
                <p className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-ink/55">{t("provenance")}:</span>
                  <TrustChip
                    trustLabel={selected.evidence.trust_label}
                    label={trustLabel(selected.evidence.trust_label)}
                  />
                </p>
                {selected.evidence.confirmed_by ? (
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-teal-brand">
                    <CheckIcon className="h-4 w-4" />
                    {t("confirmedBy", { name: selected.evidence.confirmed_by.name })}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-sm text-ink/60">{t("evidenceEmpty")}</p>
            )}

            <div className="mt-6 flex justify-end">
              <button type="button" onClick={() => setSelected(null)} className={btnOutline}>
                {t("close")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
