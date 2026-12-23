import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import {
  AwardIcon,
  BookIcon,
  BuildingIcon,
  EyeIcon,
  FlagIcon,
  RocketIcon,
  ShieldIcon,
  TagIcon,
  UserIcon,
  UsersIcon,
} from "@/components/icons";
import { ProfileBadges } from "@/components/profile-badges";
import { ProfileAddCredential, ProfileEditForm } from "@/components/profile-owner";
import { RoleAvatar, RoleIcon, isRoleKey, type RoleKey } from "@/components/role-avatar";
import { TrustChip } from "@/components/trust-chip";
import { pageMetadata } from "@/lib/metadata";
import {
  fetchProfileServer,
  isTrustLabel,
  type ProfileFetchResult,
  type PublicProfile,
} from "@/lib/profile";

type Params = { locale: string; id: string };

const VERIFICATION_STATES = ["unverified", "pending", "verified", "confirmed"];
const GATES = ["starting", "building", "founder_ready", "funded", "verified"];
const STAGES = ["starting", "building", "founder_ready", "funded"];
const VISIBILITIES = ["public", "private", "members", "members_only"];
const ROLE_STATUSES = ["active", "invited", "pending", "suspended"];

/**
 * One API read per request, shared by generateMetadata and the page.
 * Cookies forward so the owner of a private profile (and is_owner /
 * can_edit) resolve on the server; guests get the public view.
 */
const loadProfile = cache(async (id: string): Promise<ProfileFetchResult> => {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");
  return fetchProfileServer(id, cookieHeader || null);
});

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { locale, id } = await params;
  const result = await loadProfile(id);
  if (result.status !== "ok") {
    const t = await getTranslations({ locale, namespace: "profile" });
    return {
      ...pageMetadata(locale, "profile"),
      title: { absolute: `${t("notFoundTitle")} | Brewrise` },
      robots: { index: false, follow: false },
    };
  }
  const profile = result.profile;
  const t = await getTranslations({ locale, namespace: "profile" });
  const title = profile.headline
    ? `${profile.name} — ${truncate(profile.headline, 80)} | Brewrise`
    : `${profile.name} | Brewrise`;
  const description = truncate(
    profile.introduction ?? profile.headline ?? t("metaDescription", { name: profile.name }),
    160,
  );
  const indexable = !profile.visibility || profile.visibility === "public";
  return {
    title: { absolute: title },
    description,
    applicationName: "Brewrise",
    robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      type: "profile",
      siteName: "Brewrise",
      title,
      description,
      locale: locale === "vi" ? "vi_VN" : "en_US",
    },
    twitter: { card: "summary", title, description },
    icons: { icon: "/icon.svg" },
  };
}

function Section({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[1.75rem] bg-white p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink sm:text-xl">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function ProfilePage({ params }: { params: Promise<Params> }) {
  const { locale, id } = await params;
  const [t, roles, dashboard, trust, result] = await Promise.all([
    getTranslations({ locale, namespace: "profile" }),
    getTranslations({ locale, namespace: "roles" }),
    getTranslations({ locale, namespace: "dashboard" }),
    getTranslations({ locale, namespace: "projects" }),
    loadProfile(id),
  ]);

  if (result.status === "not_found") notFound();

  if (result.status === "error") {
    return (
      <main className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
        <h1 className="flex items-center gap-3 text-2xl font-bold text-ink sm:text-3xl">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white">
            <UserIcon className="h-6 w-6" />
          </span>
          {t("title")}
        </h1>
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <h2 className="text-lg font-bold text-ink">{t("errorTitle")}</h2>
          <p className="mt-2 text-sm leading-6 text-ink/70">{t("errorBody")}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href={`/profile/${id}`}
              className="inline-flex items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
            >
              {t("retry")}
            </Link>
            <Link
              href="/learning/explore"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy underline-offset-4 hover:underline"
            >
              {t("exploreLearning")}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const profile: PublicProfile = result.profile;
  const canEdit = profile.is_owner && profile.can_edit;
  const knownRoles = profile.roles.filter((item) => isRoleKey(item.role));
  const primaryRole: RoleKey = (knownRoles[0]?.role as RoleKey | undefined) ?? "personal";
  const trustLabel = (value: string | null) =>
    isTrustLabel(value) ? trust(`trust.${value}`) : "";
  const formatDate = (value: string | null) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? null
      : new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
  };

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8">
      {/* Identity header: cover band, role avatar, name, headline, chips. */}
      <section className="overflow-hidden rounded-[2rem] bg-white">
        <div className="relative h-28 bg-navy sm:h-36" aria-hidden>
          <span className="absolute bottom-4 left-5 block h-2 w-16 rounded-full bg-amber-brand sm:left-8" />
          <span className="absolute right-6 top-6 hidden h-16 w-16 rounded-full bg-white/10 sm:block" />
          <span className="absolute right-24 top-12 hidden h-8 w-8 rounded-full bg-teal-brand/40 sm:block" />
        </div>
        <div className="px-5 pb-6 sm:px-8">
          <div className="relative -mt-14 w-fit rounded-full ring-4 ring-white sm:-mt-16">
            <RoleAvatar role={primaryRole} size="xl" label={roles(primaryRole)} />
          </div>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-ink sm:text-3xl">{profile.name}</h1>
              {profile.headline ? (
                <p className="mt-1 max-w-2xl text-base leading-7 text-ink/75">{profile.headline}</p>
              ) : null}
              <p className="mt-3 flex flex-wrap items-center gap-2">
                {profile.is_owner ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-brand/25 px-2.5 py-1 text-xs font-semibold text-ink">
                    <UserIcon className="h-3.5 w-3.5" />
                    {t("ownerBadge")}
                  </span>
                ) : null}
                {profile.is_owner && profile.visibility && VISIBILITIES.includes(profile.visibility) ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-1 text-xs font-semibold text-navy">
                    <EyeIcon className="h-3.5 w-3.5" />
                    {t(`visibility.${profile.visibility}`)}
                  </span>
                ) : null}
                {profile.organizations.slice(0, 3).map((organization) => (
                  <span
                    key={organization.id}
                    className="inline-flex items-center gap-1 rounded-full bg-mist px-2.5 py-1 text-xs font-semibold text-ink/70"
                  >
                    <BuildingIcon className="h-3.5 w-3.5" />
                    {organization.name}
                  </span>
                ))}
              </p>
            </div>
            {canEdit ? <ProfileEditForm profile={profile} /> : null}
          </div>

          {knownRoles.length > 0 ? (
            <ul className="mt-5 flex flex-wrap gap-2" aria-label={t("roles")}>
              {knownRoles.map((item) => (
                <li
                  key={item.role}
                  className="inline-flex items-center gap-1.5 rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-navy"
                >
                  <RoleIcon role={item.role as RoleKey} className="h-4 w-4" />
                  {roles(item.role)}
                  {item.verification_status && VERIFICATION_STATES.includes(item.verification_status) ? (
                    <span
                      className={
                        item.verification_status === "verified" || item.verification_status === "confirmed"
                          ? "text-teal-brand"
                          : "text-ink/50"
                      }
                    >
                      · {dashboard(`verificationStatus.${item.verification_status}`)}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <Section icon={<UserIcon className="h-5 w-5 text-navy" />} title={t("about")}>
            {profile.introduction ? (
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-ink/80">
                {profile.introduction}
              </p>
            ) : (
              <p className="mt-3 text-sm text-ink/60">{t("aboutEmpty")}</p>
            )}
          </Section>

          <Section icon={<AwardIcon className="h-5 w-5 text-navy" />} title={t("badges")}>
            <ProfileBadges badges={profile.badges} locale={locale} />
          </Section>

          <Section icon={<BookIcon className="h-5 w-5 text-navy" />} title={t("credentials")}>
            {profile.credentials.length === 0 ? (
              <p className="mt-3 text-sm text-ink/60">{t("credentialsEmpty")}</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {profile.credentials.map((credential) => (
                  <li key={credential.id} className="rounded-3xl bg-mist p-5">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-ink">{credential.title}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-navy">
                        <TagIcon className="h-3.5 w-3.5" />
                        {t("external")}
                      </span>
                      <TrustChip
                        trustLabel={credential.trust_label}
                        label={trustLabel(credential.trust_label)}
                      />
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
            {canEdit ? <ProfileAddCredential userId={profile.id} /> : null}
          </Section>

          <Section icon={<RocketIcon className="h-5 w-5 text-navy" />} title={t("projects")}>
            {profile.projects.length === 0 ? (
              <p className="mt-3 text-sm text-ink/60">{t("projectsEmpty")}</p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {profile.projects.map((project) => (
                  <article key={project.id} className="rounded-3xl bg-mist p-5">
                    <h3 className="font-bold text-ink">
                      <Link href="/projects" className="underline-offset-4 hover:underline">
                        {project.name}
                      </Link>
                    </h3>
                    <p className="mt-2 flex flex-wrap items-center gap-2">
                      {project.stage && STAGES.includes(project.stage) ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-navy">
                          <FlagIcon className="h-3.5 w-3.5" />
                          {t(`stage.${project.stage}`)}
                        </span>
                      ) : null}
                      {project.visibility && VISIBILITIES.includes(project.visibility) ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-ink/60">
                          <EyeIcon className="h-3.5 w-3.5" />
                          {t(`visibility.${project.visibility}`)}
                        </span>
                      ) : null}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </Section>

          <Section icon={<FlagIcon className="h-5 w-5 text-navy" />} title={t("journey")}>
            {profile.journey.length === 0 ? (
              <p className="mt-3 text-sm text-ink/60">{t("journeyEmpty")}</p>
            ) : (
              <ol className="relative mt-5 space-y-5 border-l-2 border-mist pl-6">
                {profile.journey.map((item) => (
                  <li key={item.id} className="relative">
                    <span
                      className="absolute -left-[1.85rem] top-1 grid h-4 w-4 place-items-center rounded-full bg-navy ring-4 ring-white"
                      aria-hidden
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-brand" />
                    </span>
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{item.title}</span>
                      <TrustChip trustLabel={item.trust_label} label={trustLabel(item.trust_label)} />
                    </p>
                    {formatDate(item.occurred_at) ? (
                      <p className="mt-0.5 text-xs text-ink/55">{formatDate(item.occurred_at)}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>

        <aside className="space-y-6">
          <Section icon={<UsersIcon className="h-5 w-5 text-navy" />} title={t("roles")}>
            {knownRoles.length === 0 ? (
              <p className="mt-3 text-sm text-ink/60">{t("rolesEmpty")}</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {knownRoles.map((item) => (
                  <li key={item.role} className="flex items-start gap-3 rounded-3xl bg-mist p-4">
                    <RoleAvatar role={item.role as RoleKey} size="lg" label={roles(item.role)} />
                    <div className="min-w-0">
                      <p className="font-bold text-ink">{roles(item.role)}</p>
                      <p className="mt-1 flex flex-wrap gap-1.5 text-xs font-semibold">
                        {item.verification_status &&
                        VERIFICATION_STATES.includes(item.verification_status) ? (
                          <span className="rounded-full bg-white px-2.5 py-1 text-teal-brand">
                            {dashboard("verification")}:{" "}
                            {dashboard(`verificationStatus.${item.verification_status}`)}
                          </span>
                        ) : null}
                        {item.current_gate && GATES.includes(item.current_gate) ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-navy">
                            <FlagIcon className="h-3.5 w-3.5" />
                            {dashboard("currentGate")}: {dashboard(`gate.${item.current_gate}`)}
                          </span>
                        ) : null}
                        {item.status && ROLE_STATUSES.includes(item.status) ? (
                          <span className="rounded-full bg-white px-2.5 py-1 text-ink/60">
                            {t(`roleStatus.${item.status}`)}
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section icon={<BuildingIcon className="h-5 w-5 text-navy" />} title={t("organizations")}>
            {profile.organizations.length === 0 ? (
              <p className="mt-3 text-sm text-ink/60">{t("organizationsEmpty")}</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {profile.organizations.map((organization) => (
                  <li key={organization.id} className="rounded-3xl bg-mist p-4">
                    <p className="flex items-center gap-2 font-bold text-ink">
                      <BuildingIcon className="h-4 w-4 shrink-0 text-navy" />
                      {organization.name}
                    </p>
                    {organization.membership_role && isRoleKey(organization.membership_role) ? (
                      <p className="mt-1 text-xs font-semibold text-teal-brand">
                        {roles(organization.membership_role)}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <section className="rounded-[1.75rem] bg-navy p-6 text-white">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <ShieldIcon className="h-5 w-5" />
              {t("reputationTitle")}
            </h2>
            <p className="mt-2 text-sm leading-6 text-white/85">{t("reputationBody")}</p>
          </section>
        </aside>
      </div>
    </main>
  );
}
