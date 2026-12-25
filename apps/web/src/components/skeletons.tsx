"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowLeftIcon } from "./icons";
import { RoleAvatar, RoleIcon, type RoleKey } from "./role-avatar";

/**
 * Static-text-first loading shells.
 *
 * Rule (flagged in review): static headings, subtitles, section titles
 * and labels are known from i18n before any request resolves, so they
 * paint as real text on the first frame — never as skeleton bars.
 * Skeletons cover data regions only (cards, counts, names, lists) and
 * reserve their final geometry so content landing causes no layout
 * shift. Each shell takes its static strings as props, so the client
 * page (useTranslations) and the route loading.tsx (getTranslations on
 * the server) render the identical first frame.
 */

export function SkelBar({ className = "" }: { className?: string }) {
  return <span className={`block rounded-full bg-navy/10 ${className}`} aria-hidden />;
}

export function SkelAvatar({ className = "h-11 w-11" }: { className?: string }) {
  return <span className={`block shrink-0 rounded-full bg-navy/10 ${className}`} aria-hidden />;
}

export function SkelPill({ className = "h-9 w-24" }: { className?: string }) {
  return <span className={`block shrink-0 rounded-full bg-navy/10 ${className}`} aria-hidden />;
}

export function SkelCard({ className = "" }: { className?: string }) {
  return (
    <div className={`min-h-44 rounded-[1.75rem] bg-white p-5 ${className}`} aria-hidden>
      <div className="flex items-center gap-3">
        <SkelAvatar />
        <div className="min-w-0 flex-1">
          <SkelBar className="h-4 w-3/4" />
          <SkelBar className="mt-2 h-3 w-1/2" />
        </div>
      </div>
      <SkelBar className="mt-5 h-3.5 w-full" />
      <SkelBar className="mt-2.5 h-3.5 w-4/5" />
      <div className="mt-5 flex gap-2">
        <SkelPill className="h-7 w-20" />
        <SkelPill className="h-7 w-24" />
      </div>
    </div>
  );
}

export function SkelCardGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: count }, (_, index) => (
        <SkelCard key={index} />
      ))}
    </div>
  );
}

/**
 * Delays data-region skeleton visibility ~200ms to avoid flash on fast
 * responses. Geometry is reserved from first paint (opacity 0), then
 * fades in. Never wrap static text in this: it would hide known copy.
 */
export function DelayedSkeleton({ children, delayMs = 200 }: { children: ReactNode; delayMs?: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);
  return (
    <div className={`animate-pulse transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`} aria-busy="true">
      {children}
    </div>
  );
}

/** Real static page heading: icon tile, title and subtitle as text. */
export function StaticHeading({
  icon,
  title,
  subtitle,
}: {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
}) {
  return (
    <>
      <h1 className="flex items-center gap-3 text-2xl font-bold text-ink sm:text-3xl">
        {icon ? (
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-navy text-white">{icon}</span>
        ) : null}
        {title}
      </h1>
      {subtitle ? <p className="mt-2 text-sm text-ink/60">{subtitle}</p> : null}
    </>
  );
}

export function StaticBackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy underline-offset-4 hover:underline"
    >
      <ArrowLeftIcon className="h-4 w-4" />
      {label}
    </Link>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">{children}</main>;
}

function StaticSectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <>
      <h2 className="text-lg font-bold text-ink sm:text-xl">{title}</h2>
      {subtitle ? <p className="mt-1 text-sm text-ink/60">{subtitle}</p> : null}
    </>
  );
}

export type LearningHubShellCopy = {
  title: string;
  subtitle: string;
  myCourses: string;
  explorePaths: string;
  popularPaths: string;
  popularPathsSub: string;
  freeStarter: string;
  freeStarterSub: string;
  stageCards: string;
  stageCardsSub: string;
  proofTitle: string;
  proofBody: string;
  proofLabels: [string, string, string];
  testimonials: string;
  testimonialsComing: string;
  quizTitle: string;
  quizBody: string;
};

/** /learning hub: every static heading paints; cards/counts skeleton. */
export function LearningHubShell({ copy, icon }: { copy: LearningHubShellCopy; icon?: ReactNode }) {
  return (
    <Shell>
      <StaticHeading icon={icon} title={copy.title} subtitle={copy.subtitle} />
      <DelayedSkeleton>
        <div className="mt-6 min-h-36 rounded-[1.75rem] bg-white p-6" aria-hidden>
          <SkelBar className="h-3 w-28" />
          <SkelBar className="mt-4 h-7 w-64 max-w-full" />
          <SkelBar className="mt-3 h-2.5 w-full" />
          <SkelBar className="mt-2.5 h-3 w-48 max-w-full" />
        </div>
      </DelayedSkeleton>
      <section className="mt-10">
        <StaticSectionTitle title={copy.myCourses} />
        <DelayedSkeleton>
          <div className="mt-4"><SkelCardGrid count={3} /></div>
        </DelayedSkeleton>
      </section>
      <section className="mt-10">
        <StaticSectionTitle title={copy.explorePaths} />
        <DelayedSkeleton>
          <div className="mt-4"><SkelCardGrid count={3} /></div>
        </DelayedSkeleton>
      </section>
      <section className="mt-10 rounded-[1.75rem] bg-white p-6">
        <StaticSectionTitle title={copy.popularPaths} subtitle={copy.popularPathsSub} />
        <DelayedSkeleton>
          <div className="mt-4"><SkelCardGrid count={3} /></div>
        </DelayedSkeleton>
      </section>
      <section className="mt-10">
        <StaticSectionTitle title={copy.freeStarter} subtitle={copy.freeStarterSub} />
        <DelayedSkeleton>
          <div className="mt-4"><SkelCardGrid count={3} /></div>
        </DelayedSkeleton>
      </section>
      <section className="mt-10 rounded-[1.75rem] bg-white p-6">
        <StaticSectionTitle title={copy.stageCards} subtitle={copy.stageCardsSub} />
        <DelayedSkeleton>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden>
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="min-h-28 rounded-3xl bg-mist p-5">
                <SkelBar className="h-5 w-24" />
                <SkelBar className="mt-3 h-3.5 w-32 max-w-full" />
              </div>
            ))}
          </div>
        </DelayedSkeleton>
      </section>
      <section className="mt-10 grid gap-4 lg:grid-cols-2">
        <div className="rounded-[1.75rem] bg-navy p-6 text-white">
          <h2 className="text-xl font-bold">{copy.proofTitle}</h2>
          <p className="mt-2 text-sm leading-6 text-white/85">{copy.proofBody}</p>
          <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            {copy.proofLabels.map((label) => (
              <div key={label} className="rounded-3xl bg-white/10 p-4">
                <dd aria-hidden>
                  <span className="block h-7 w-10 rounded-full bg-white/20" />
                </dd>
                <dt className="mt-1 text-xs text-white/75">{label}</dt>
              </div>
            ))}
          </dl>
        </div>
        <div className="space-y-4">
          <div className="rounded-[1.75rem] bg-white p-6">
            <h2 className="text-xl font-bold text-ink">{copy.testimonials}</h2>
            <p className="mt-2 text-sm leading-6 text-ink/70">{copy.testimonialsComing}</p>
          </div>
          <div className="rounded-[1.75rem] bg-white p-6">
            <h2 className="text-xl font-bold text-ink">{copy.quizTitle}</h2>
            <p className="mt-2 text-sm leading-6 text-ink/70">{copy.quizBody}</p>
          </div>
        </div>
      </section>
    </Shell>
  );
}

function StaticFilterRow({
  searchPlaceholder,
  labels,
}: {
  searchPlaceholder: string;
  labels: string[];
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 rounded-[1.75rem] bg-white p-4">
      <label className="flex min-w-0 flex-1 basis-56 items-center gap-2 rounded-full bg-mist px-3.5 py-2.5">
        <input
          disabled
          placeholder={searchPlaceholder}
          className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink/45"
        />
      </label>
      {labels.map((label) => (
        <span key={label} className="flex items-center gap-2 text-sm font-medium text-ink/70">
          {label}
          <SkelPill className="h-10 w-24" />
        </span>
      ))}
    </div>
  );
}

export type MyCoursesShellCopy = {
  backLabel: string;
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  filterLabels: string[];
};

/** /learning/my: back link, heading, subtitle, filter labels static. */
export function MyCoursesShell({ copy, icon }: { copy: MyCoursesShellCopy; icon?: ReactNode }) {
  return (
    <Shell>
      <StaticBackLink href="/learning" label={copy.backLabel} />
      <div className="mt-3">
        <StaticHeading icon={icon} title={copy.title} subtitle={copy.subtitle} />
      </div>
      <StaticFilterRow searchPlaceholder={copy.searchPlaceholder} labels={copy.filterLabels} />
      <DelayedSkeleton>
        <div className="mt-6"><SkelCardGrid count={6} /></div>
      </DelayedSkeleton>
    </Shell>
  );
}

export type ExploreShellCopy = {
  backLabel: string;
  title: string;
  subtitle: string;
  curatedTitle: string;
  catalogueTitle: string;
  searchPlaceholder: string;
  filterLabels: string[];
};

/** /learning/explore: headings and filter labels static, cards skeleton. */
export function ExploreShell({ copy, icon }: { copy: ExploreShellCopy; icon?: ReactNode }) {
  return (
    <Shell>
      <StaticBackLink href="/learning" label={copy.backLabel} />
      <div className="mt-3">
        <StaticHeading icon={icon} title={copy.title} subtitle={copy.subtitle} />
      </div>
      <section className="mt-8">
        <StaticSectionTitle title={copy.curatedTitle} />
        <DelayedSkeleton>
          <div className="mt-4"><SkelCardGrid count={3} /></div>
        </DelayedSkeleton>
      </section>
      <section className="mt-10">
        <StaticSectionTitle title={copy.catalogueTitle} />
        <StaticFilterRow searchPlaceholder={copy.searchPlaceholder} labels={copy.filterLabels} />
        <DelayedSkeleton>
          <div className="mt-6"><SkelCardGrid count={6} /></div>
        </DelayedSkeleton>
      </section>
    </Shell>
  );
}

/** /learning/[enrollmentId]: back link static, workspace data skeleton. */
export function CourseWorkspaceShell({ backLabel }: { backLabel: string }) {
  return (
    <Shell>
      <StaticBackLink href="/learning" label={backLabel} />
      <DelayedSkeleton>
        <div className="mt-4 min-h-28 rounded-[1.75rem] bg-white p-6" aria-hidden>
          <SkelBar className="h-7 w-72 max-w-full" />
          <SkelBar className="mt-4 h-2.5 w-full" />
          <SkelBar className="mt-2.5 h-3 w-56 max-w-full" />
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-[20rem_1fr]" aria-hidden>
          <div className="min-h-96 rounded-[1.75rem] bg-white p-5">
            <SkelBar className="h-5 w-36" />
            {Array.from({ length: 6 }, (_, index) => (
              <SkelBar key={index} className="mt-4 h-4 w-full" />
            ))}
          </div>
          <div className="min-h-96 rounded-[1.75rem] bg-white p-6">
            <SkelBar className="h-6 w-64 max-w-full" />
            <SkelBar className="mt-5 h-3.5 w-full" />
            <SkelBar className="mt-2.5 h-3.5 w-11/12" />
            <SkelBar className="mt-2.5 h-3.5 w-4/5" />
            <SkelBar className="mt-2.5 h-3.5 w-3/5" />
          </div>
        </div>
      </DelayedSkeleton>
    </Shell>
  );
}

export type PathDetailShellCopy = {
  backLabel: string;
  statLabels: [string, string, string, string];
  whatYouLearn: string;
  evidenceCreated: string;
  evidenceBody: string;
  curriculum: string;
  instructors: string;
  reviews: string;
  reviewsComing: string;
  faq: string;
};

/** /learning/path/[id]: static section titles/body, path data skeleton. */
export function PathDetailShell({ copy }: { copy: PathDetailShellCopy }) {
  return (
    <Shell>
      <StaticBackLink href="/learning/explore" label={copy.backLabel} />
      <DelayedSkeleton>
        <div className="mt-4 min-h-52 rounded-[1.75rem] bg-white p-6" aria-hidden>
          <SkelBar className="h-9 w-96 max-w-full" />
          <SkelBar className="mt-3 h-9 w-64 max-w-full" />
          <SkelBar className="mt-4 h-3.5 w-80 max-w-full" />
          <div className="mt-6 flex gap-2">
            <SkelPill className="h-11 w-36" />
            <SkelPill className="h-11 w-28" />
          </div>
        </div>
      </DelayedSkeleton>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {copy.statLabels.map((label) => (
          <div key={label} className="min-h-24 rounded-[1.75rem] bg-white p-5">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink/50">{label}</dt>
            <dd aria-hidden className="mt-2">
              <SkelBar className="h-7 w-14" />
            </dd>
          </div>
        ))}
      </dl>
      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-[1.75rem] bg-white p-6">
          <StaticSectionTitle title={copy.whatYouLearn} />
          <DelayedSkeleton>
            <div aria-hidden>
              {Array.from({ length: 4 }, (_, index) => (
                <SkelBar key={index} className="mt-4 h-3.5 w-4/5" />
              ))}
            </div>
          </DelayedSkeleton>
        </div>
        <div className="rounded-[1.75rem] bg-white p-6">
          <StaticSectionTitle title={copy.evidenceCreated} />
          <p className="mt-3 text-sm leading-6 text-ink/70">{copy.evidenceBody}</p>
        </div>
      </section>
      <section className="mt-10">
        <StaticSectionTitle title={copy.curriculum} />
        <DelayedSkeleton>
          <div className="mt-4 space-y-3" aria-hidden>
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="min-h-20 rounded-[1.75rem] bg-white p-5">
                <SkelBar className="h-5 w-2/3" />
                <SkelBar className="mt-2.5 h-3 w-1/3" />
              </div>
            ))}
          </div>
        </DelayedSkeleton>
      </section>
      <section className="mt-10">
        <StaticSectionTitle title={copy.instructors} />
        <DelayedSkeleton>
          <div className="mt-4"><SkelCardGrid count={3} /></div>
        </DelayedSkeleton>
      </section>
      <section className="mt-10 rounded-[1.75rem] bg-white p-6">
        <StaticSectionTitle title={copy.reviews} />
        <p className="mt-3 text-sm text-ink/70">{copy.reviewsComing}</p>
      </section>
      <section className="mt-10">
        <StaticSectionTitle title={copy.faq} />
        <DelayedSkeleton>
          <div className="mt-4 space-y-3" aria-hidden>
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="min-h-16 rounded-[1.75rem] bg-white p-5">
                <SkelBar className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        </DelayedSkeleton>
      </section>
    </Shell>
  );
}

export type ProjectsShellCopy = {
  title: string;
  subtitle: string;
  sectionTitles: [string, string, string, string];
  createPlaceholder: string;
  createLabel: string;
};

/** /projects: heading, list titles and create form static; data skeleton. */
export function ProjectsShell({ copy }: { copy: ProjectsShellCopy }) {
  return (
    <Shell>
      <StaticHeading title={copy.title} subtitle={copy.subtitle} />
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {copy.sectionTitles.map((title) => (
          <section key={title} className="rounded-[1.75rem] bg-white p-5">
            <h2 className="text-sm font-bold uppercase tracking-wide text-navy">{title}</h2>
            <DelayedSkeleton>
              <div aria-hidden>
                <div className="mt-3 min-h-16 rounded-3xl bg-mist p-4">
                  <SkelBar className="h-4 w-3/4" />
                  <SkelBar className="mt-2 h-3 w-1/2" />
                </div>
              </div>
            </DelayedSkeleton>
          </section>
        ))}
      </div>
      <form className="mt-4 flex flex-wrap gap-3 rounded-[1.75rem] bg-white p-5">
        <input
          disabled
          placeholder={copy.createPlaceholder}
          className="min-w-0 flex-1 basis-64 rounded-full bg-mist px-4 py-2.5 text-sm outline-none placeholder:text-ink/45"
        />
        <button
          type="button"
          disabled
          className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white opacity-60"
        >
          {copy.createLabel}
        </button>
      </form>
      <DelayedSkeleton>
        <div className="mt-6 min-h-80 rounded-[1.75rem] bg-white p-6" aria-hidden>
          <SkelBar className="h-7 w-72 max-w-full" />
          <SkelBar className="mt-4 h-3.5 w-full" />
          <SkelBar className="mt-2.5 h-3.5 w-4/5" />
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="min-h-20 rounded-3xl bg-mist p-4">
                <SkelBar className="h-3 w-24" />
                <SkelBar className="mt-2.5 h-4 w-3/4" />
              </div>
            ))}
          </div>
        </div>
      </DelayedSkeleton>
    </Shell>
  );
}

/**
 * /me and /me/{role}: the management eyebrow, role avatar and role name
 * are known from the route, so they render for real; only the account
 * data regions skeleton.
 */
export function DashboardShell({
  role,
  roleLabel,
  dashboardLabel,
}: {
  role?: RoleKey;
  roleLabel?: string;
  dashboardLabel: string;
}) {
  return (
    <Shell>
      <div className="flex min-h-[8.5rem] flex-wrap items-center gap-4 rounded-[1.75rem] bg-white p-5 sm:p-6">
        {role && roleLabel ? (
          <RoleAvatar role={role} size="lg" label={roleLabel} />
        ) : (
          <SkelAvatar className="h-16 w-16" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-brand">{dashboardLabel}</p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-ink sm:text-3xl">
            {role ? <RoleIcon role={role} className="h-7 w-7 shrink-0 text-navy" /> : null}
            {roleLabel ?? dashboardLabel}
          </h1>
          <DelayedSkeleton>
            <div aria-hidden>
              <SkelBar className="mt-3 h-3.5 w-56 max-w-full" />
              <SkelBar className="mt-2.5 h-5 w-40 max-w-full" />
            </div>
          </DelayedSkeleton>
        </div>
      </div>
      <DelayedSkeleton>
        <div className="mt-5 flex min-h-10 flex-wrap gap-2" aria-hidden>
          <SkelBar className="h-10 w-28" />
          <SkelBar className="h-10 w-32" />
          <SkelBar className="h-10 w-24" />
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-3" aria-hidden>
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="min-h-[6.25rem] rounded-[1.75rem] bg-white p-5">
              <SkelBar className="h-3 w-24" />
              <SkelBar className="mt-3 h-7 w-14" />
            </div>
          ))}
        </div>
        <div className="mt-10 min-h-56 rounded-[1.75rem] bg-white p-6" aria-hidden>
          <SkelBar className="h-5 w-48 max-w-full" />
          <SkelBar className="mt-4 h-3.5 w-full" />
          <SkelBar className="mt-2.5 h-3.5 w-4/5" />
          <SkelBar className="mt-2.5 h-3.5 w-3/5" />
        </div>
      </DelayedSkeleton>
    </Shell>
  );
}

/**
 * /me/switch and /me/switch/{role} picker rows. These shells exist
 * because nested switch routes otherwise inherit /me/loading.tsx and
 * flash the personal dashboard shell before the picker lands: clicking
 * a multi-organization role must go straight to the organization
 * picker, with no intermediate dashboard frame. Row geometry mirrors
 * RolePicker exactly (min-h-[5.5rem] cards; role rows carry the lg
 * avatar circle, organization rows the h-12 building tile).
 */
export function PickerRowsSkeleton({ variant }: { variant: "role" | "organization" }) {
  return (
    <DelayedSkeleton>
      <div className={`${variant === "organization" ? "mt-2" : "mt-6"} space-y-3`} aria-hidden>
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex min-h-[5.5rem] items-center gap-4 rounded-[1.75rem] bg-white p-5">
            {variant === "organization" ? (
              <span className="block h-12 w-12 shrink-0 rounded-2xl bg-navy/10" />
            ) : (
              <SkelAvatar className="h-16 w-16" />
            )}
            <div className="min-w-0 flex-1">
              <SkelBar className="h-4 w-40 max-w-full" />
              <SkelBar className="mt-2.5 h-3.5 w-56 max-w-full" />
            </div>
            <SkelBar className="h-5 w-5 shrink-0" />
          </div>
        ))}
      </div>
    </DelayedSkeleton>
  );
}

/** /me/switch: static title/subtitle paint; only the role list skeletons. */
export function RolePickerShell({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <main className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-ink/65">{subtitle}</p>
      <PickerRowsSkeleton variant="role" />
    </main>
  );
}

/**
 * /me/switch/{role}: static title and back link paint; the subtitle
 * names the role, which loading.tsx cannot know (it receives no
 * params), so its line is reserved as a skeleton bar and only the
 * organization list skeletons below it.
 */
export function OrganizationPickerShell({ title, backLabel }: { title: string; backLabel: string }) {
  return (
    <main className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
      <DelayedSkeleton>
        <div className="mt-2 flex h-6 items-center" aria-hidden>
          <SkelBar className="h-3.5 w-72 max-w-full" />
        </div>
      </DelayedSkeleton>
      <div className="mt-6">
        <Link
          href="/me/switch"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-navy underline-offset-4 hover:underline"
        >
          ← {backLabel}
        </Link>
        <PickerRowsSkeleton variant="organization" />
      </div>
    </main>
  );
}

export type ProfileShellCopy = {
  about: string;
  roles: string;
  organizations: string;
  badges: string;
  projects: string;
  journey: string;
  brewbaseEyebrow: string;
  brewbaseTitle: string;
  brewbaseBody: string;
};

/** /profile/{id}: static section titles paint; identity data skeleton. */
export function ProfileShell({ copy }: { copy: ProfileShellCopy }) {
  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8">
      <section className="overflow-hidden rounded-[2rem] bg-white">
        <div className="relative h-28 bg-navy sm:h-36" aria-hidden>
          <span className="absolute bottom-4 left-5 block h-2 w-16 rounded-full bg-amber-brand sm:left-8" />
        </div>
        <div className="px-5 pb-6 sm:px-8">
          <DelayedSkeleton>
            <div aria-hidden>
              <SkelAvatar className="relative -mt-14 h-28 w-28 ring-4 ring-white sm:-mt-16 sm:h-32 sm:w-32" />
              <SkelBar className="mt-4 h-8 w-64 max-w-full" />
              <SkelBar className="mt-3 h-4 w-96 max-w-full" />
              <div className="mt-4 flex gap-2">
                <SkelPill className="h-8 w-32" />
                <SkelPill className="h-8 w-28" />
              </div>
            </div>
          </DelayedSkeleton>
        </div>
      </section>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          {[copy.about, copy.badges, copy.projects, copy.journey].map((title) => (
            <section key={title} className="rounded-[1.75rem] bg-white p-6">
              <StaticSectionTitle title={title} />
              <DelayedSkeleton>
                <div aria-hidden>
                  <SkelBar className="mt-4 h-3.5 w-full" />
                  <SkelBar className="mt-2.5 h-3.5 w-4/5" />
                  <SkelBar className="mt-2.5 h-3.5 w-3/5" />
                </div>
              </DelayedSkeleton>
            </section>
          ))}
        </div>
        <aside className="space-y-6">
          {[copy.roles, copy.organizations].map((title) => (
            <section key={title} className="rounded-[1.75rem] bg-white p-6">
              <StaticSectionTitle title={title} />
              <DelayedSkeleton>
                <div aria-hidden>
                  <SkelBar className="mt-4 h-4 w-3/4" />
                  <SkelBar className="mt-3 h-4 w-1/2" />
                </div>
              </DelayedSkeleton>
            </section>
          ))}
          <section className="rounded-[1.75rem] bg-navy p-6 text-white">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-brand">{copy.brewbaseEyebrow}</p>
            <h2 className="mt-2 text-lg font-bold">{copy.brewbaseTitle}</h2>
            <p className="mt-2 text-sm leading-6 text-white/85">{copy.brewbaseBody}</p>
          </section>
        </aside>
      </div>
    </main>
  );
}
