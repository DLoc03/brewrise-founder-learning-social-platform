"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import type { CurrentUser } from "@/lib/auth";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import {
  TEACHING_SECTION_EVENT,
  isTeachingSection,
  teachingSectionFromLocation,
  type TeachingSection,
} from "@/lib/space-sections";
import { ArrowRightIcon } from "./icons";
import { InstructorAssignments, instructorCard } from "./instructor-assignments";
import { InstructorCourses } from "./instructor-courses";
import { InstructorOverview } from "./instructor-overview";
import { InstructorQueue } from "./instructor-queue";

type OrgOption = { organizationId: number; name: string; role: "instructor" | "organization_admin" };

/**
 * Teaching space sections — Tổng quan (todo), Chấm bài, Bài tập,
 * Khóa học — chosen in the single Protected sidebar (space-shell.tsx),
 * never a second inner sidebar. Lớp học is its own route; the legacy
 * ?section=learners (and ?section=classes) redirects there, keeping
 * the all-learners tab for the old learners link. The organization
 * scope is the acting context already chosen in the
 * role/organization switcher; this workspace shows exactly that
 * organization and never re-offers organization switching.
 * Organization admins get a view-only space, queue included.
 */
export function InstructorWorkspace({ user }: { user: CurrentUser }) {
  const t = useTranslations("learning");
  const pathname = usePathname();
  const router = useRouter();
  const [tab, setTab] = useState<TeachingSection>("overview");

  // Section comes from the sidebar via ?section= / the section event;
  // Back/forward re-reads the URL. Overview is the bare URL.
  useEffect(() => {
    const sync = () => {
      const section = new URLSearchParams(window.location.search).get("section");
      if (section === "learners") {
        router.replace("/me/instructor/classes?tab=learners");
        return;
      }
      if (section === "classes") {
        router.replace("/me/instructor/classes");
        return;
      }
      setTab(teachingSectionFromLocation());
    };
    sync();
    const onSection = (event: Event) => {
      const detail = (event as CustomEvent<TeachingSection>).detail;
      if (isTeachingSection(detail) && detail !== "classes") setTab(detail);
    };
    const onPop = () => sync();
    window.addEventListener(TEACHING_SECTION_EVENT, onSection);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener(TEACHING_SECTION_EVENT, onSection);
      window.removeEventListener("popstate", onPop);
    };
  }, [router]);

  const organizations = useMemo<OrgOption[]>(() => {
    const map = new Map<string, OrgOption>();
    for (const membership of user.organization_memberships) {
      if (membership.membership_role !== "instructor" && membership.membership_role !== "organization_admin") continue;
      map.set(`${membership.organization_id}:${membership.membership_role}`, {
        organizationId: membership.organization_id,
        name: membership.organization.name,
        role: membership.membership_role as OrgOption["role"],
      });
    }
    return [...map.values()];
  }, [user]);

  // Organization scope is the acting context from the switcher — shown
  // here, never re-chosen here. A context that does not match an
  // instructor/organization-admin membership opens nothing.
  const acting = user.acting_context;
  const selectedOrg =
    acting.type === "organization"
      ? (organizations.find(
          (org) => org.organizationId === acting.organization_id && org.role === acting.membership_role,
        ) ?? null)
      : null;
  const organizationId = selectedOrg?.organizationId ?? null;
  const isInstructor = selectedOrg?.role === "instructor";
  const basePath = pathname === "/me/organization_admin" ? "/me/organization_admin" : "/me/instructor";

  if (organizations.length === 0) return null;

  return (
    <section aria-label={t("workspaceTitle")}>
      {!isInstructor && selectedOrg ? (
        <p className="mb-4">
          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-navy shadow-[0_2px_16px_rgba(18,59,109,0.07)]">
            {t("workspaceViewOnly")}
          </span>
        </p>
      ) : null}
      <div className="min-w-0">
        {organizationId === null ? (
          <section className={`${instructorCard} p-6`}>
            <p className="text-sm leading-6 text-ink/70">{t("workspaceSelectOrganization")}</p>
            <Link
              href="/me/switch/instructor"
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"
            >
              {t("workspaceChooseOrganization")}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </section>
        ) : tab === "assignments" ? (
          <InstructorAssignments key={organizationId} canManageHint={isInstructor} />
        ) : tab === "queue" ? (
          <InstructorQueue key={organizationId} user={user} controlledOrganizationId={organizationId} />
        ) : tab === "courses" ? (
          <InstructorCourses key={organizationId} organizationName={selectedOrg?.name} />
        ) : (
          <InstructorOverview key={organizationId} basePath={basePath} />
        )}
      </div>
    </section>
  );
}
