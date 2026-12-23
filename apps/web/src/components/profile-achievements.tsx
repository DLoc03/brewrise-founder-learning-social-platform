"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ProfileBadge, ProfileCredential } from "@/lib/profile";
import { BookIcon } from "./icons";
import { ProfileBadges } from "./profile-badges";
import { ProfileAddCredential } from "./profile-owner";

type Tab = "brewrise" | "personal";

/**
 * Huy hiệu và Thành tựu: pill tabs switch between Brewrise achievements
 * (earned badges) and personal achievements (owner-listed external
 * credentials) inside one container instead of two stacked lists.
 * Provenance labels appear only inside badge details.
 */
export function ProfileAchievements({
  badges,
  credentials,
  locale,
  canEdit,
  userId,
}: {
  badges: ProfileBadge[];
  credentials: ProfileCredential[];
  locale: string;
  canEdit: boolean;
  userId: number;
}) {
  const t = useTranslations("profile");
  const [tab, setTab] = useState<Tab>("brewrise");
  const formatDate = (value: string | null) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? null
      : new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
  };
  const pill = (value: Tab, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === value}
      onClick={() => setTab(value)}
      className={`min-h-11 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${
        tab === value ? "bg-navy text-white" : "bg-mist text-navy hover:bg-navy/10"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div role="tablist" aria-label={t("badges")} className="mt-4 flex flex-wrap gap-2">
        {pill("brewrise", t("achievementsBrewrise"))}
        {pill("personal", t("achievementsPersonal"))}
      </div>
      {tab === "brewrise" ? (
        <div role="tabpanel">
          <p className="mt-3 text-sm text-ink/60">{t("achievementsBrewriseHint")}</p>
          <ProfileBadges badges={badges} locale={locale} />
        </div>
      ) : (
        <div role="tabpanel">
          <p className="mt-3 text-sm text-ink/60">{t("achievementsPersonalHint")}</p>
          {credentials.length === 0 ? (
            <p className="mt-3 text-sm text-ink/60">{t("credentialsEmpty")}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {credentials.map((credential) => (
                <li key={credential.id} className="rounded-3xl bg-mist p-5">
                  <p className="flex items-center gap-2 font-bold text-ink">
                    <BookIcon className="h-4 w-4 shrink-0 text-navy" />
                    {credential.title}
                  </p>
                  <p className="mt-1.5 text-sm text-ink/60">
                    {credential.issuer}
                    {credential.issuer && formatDate(credential.issued_on) ? " · " : ""}
                    {formatDate(credential.issued_on)
                      ? t("issuedOn", { date: formatDate(credential.issued_on)! })
                      : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {canEdit ? <ProfileAddCredential userId={userId} /> : null}
        </div>
      )}
    </div>
  );
}
