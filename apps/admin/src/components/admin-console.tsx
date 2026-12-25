"use client";

/**
 * BR-009 administration zone: its own sidebar layout, separate from the
 * learning and social zones. Static headings paint first; skeletons
 * reserve only the data regions. Every decision needs a reason, which
 * the API records in the audit log with the acting context.
 */

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { fetchMe, switchContext, type CurrentUser } from "@/lib/auth";
import {
  archiveRule,
  createRule,
  decideApproval,
  fetchAdminOverview,
  fetchApprovals,
  fetchAuditLogs,
  fetchOrganizationOverview,
  fetchRules,
  setMemberStatus,
  type AdminOverview,
  type ApprovalItem,
  type AuditEntry,
  type OrganizationOverview,
  type PlatformRuleItem,
} from "@/lib/admin";
import { DelayedSkeleton, SkelBar, SkelCardGrid } from "./skeletons";
import { btnOutline, btnPrimary } from "./ui";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { fieldErrorsOf } from "@/lib/api-error";
import { BuildingIcon, CheckIcon, DashboardIcon, FlagIcon, PlayIcon, SettingsIcon, ShieldIcon, UsersIcon } from "./icons";

type Section = "overview" | "approvals" | "rules" | "audit" | "organization";

const KNOWN_ACTIONS = new Set([
  "admin.role_approved", "admin.role_rejected", "admin.organization_approved",
  "admin.organization_rejected", "admin.user_suspended", "admin.user_reactivated",
  "admin.rule_created", "admin.rule_updated", "organization.member_suspended",
  "organization.member_reactivated", "organization.members_viewed", "auth.registered",
  "auth.logged_in", "auth.logged_out", "auth.context_switched", "profile.updated",
]);

export function AdminConsole() {
  const t = useTranslations("admin");
  const tv = useTranslations("validation");
  const roles = useTranslations("roles");
  const locale = useLocale();
  const [user, setUser] = useState<CurrentUser | null | undefined>(undefined);
  const [section, setSection] = useState<Section>("overview");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [approvals, setApprovals] = useState<ApprovalItem[] | null>(null);
  const [rules, setRules] = useState<PlatformRuleItem[] | null>(null);
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [orgOverview, setOrgOverview] = useState<OrganizationOverview | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleBody, setRuleBody] = useState("");
  const [ruleReason, setRuleReason] = useState("");
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const adminOrgs = user?.organization_memberships.filter((item) => item.membership_role === "organization_admin") ?? [];
  const isPlatform = Boolean(user?.is_platform_admin);
  const hasAccess = isPlatform || adminOrgs.length > 0;

  const loadPlatform = useCallback(async () => {
    await switchContext({ type: "platform" });
    const [nextOverview, nextApprovals, nextRules, nextAudit] = await Promise.all([
      fetchAdminOverview(), fetchApprovals(), fetchRules(), fetchAuditLogs(),
    ]);
    setOverview(nextOverview);
    setApprovals(nextApprovals);
    setRules(nextRules);
    setAudit(nextAudit);
  }, []);

  const loadOrganization = useCallback(async (organizationId: number) => {
    await switchContext({ type: "organization", organization_id: organizationId, membership_role: "organization_admin" });
    const [nextOverview, nextAudit] = await Promise.all([
      fetchOrganizationOverview(organizationId), fetchAuditLogs(),
    ]);
    setOrgOverview(nextOverview);
    setAudit(nextAudit);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchMe()
      .then(async (me) => {
        if (cancelled) return;
        setUser(me);
        if (!me) return;
        try {
          if (me.is_platform_admin) await loadPlatform();
          else {
            const first = me.organization_memberships.find((item) => item.membership_role === "organization_admin");
            if (first) {
              setSection("organization");
              await loadOrganization(first.organization_id);
            }
          }
        } catch {
          if (!cancelled) setToast({ title: t("toastAdminLoadFailedTitle"), message: t("toastAdminLoadFailedMessage"), tone: "error" });
        }
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openSection(next: Section) {
    setSection(next);
    setToast(null);
    try {
      if (next === "organization" && adminOrgs[0]) await loadOrganization(adminOrgs[0].organization_id);
      else if (next !== "organization" && isPlatform) await loadPlatform();
      else if (next === "audit" && adminOrgs[0]) await loadOrganization(adminOrgs[0].organization_id);
    } catch {
      setToast({ title: t("toastAdminSectionFailedTitle"), message: t("toastAdminSectionFailedMessage"), tone: "error" });
    }
  }

  // Reason fields share one shape (required, 3-500 chars) but each names
  // its own decision in the message, client-side and for API 422s alike.
  const reasonError = (reason: string, enter: string, min: string, max: string) =>
    !reason ? tv(enter as never) : reason.length < 3 ? tv(min as never) : reason.length > 500 ? tv(max as never) : "";

  async function decide(item: ApprovalItem, decision: "approve" | "reject") {
    const reason = (reasons[`${item.kind}-${item.id}`] ?? "").trim();
    const reasonProblem = reasonError(reason, "enterDecisionReason", "decisionReasonMinLength", "decisionReasonTooLong");
    if (reasonProblem) {
      setFieldErrors((c) => ({ ...c, [`${item.kind}-${item.id}`]: reasonProblem }));
      setToast({ title: t("toastDecisionFixTitle"), message: reasonProblem, tone: "warning" });
      return;
    }
    setFieldErrors((c) => ({ ...c, [`${item.kind}-${item.id}`]: "" }));
    setBusy(true);
    try {
      await decideApproval(item, decision, reason);
      setToast(decision === "approve"
        ? { title: t("toastDecisionApprovedTitle"), message: t("toastDecisionApprovedMessage"), tone: "success" }
        : { title: t("toastDecisionRejectedTitle"), message: t("toastDecisionRejectedMessage"), tone: "success" });
      await loadPlatform();
    } catch (error) {
      if (fieldErrorsOf(error).reason) {
        const message = reasonError(reason, "enterDecisionReason", "decisionReasonMinLength", "decisionReasonTooLong") || tv("enterDecisionReason");
        setFieldErrors((c) => ({ ...c, [`${item.kind}-${item.id}`]: message }));
        setToast({ title: t("toastDecisionFixTitle"), message, tone: "warning" });
      } else {
        setToast({ title: t("toastDecisionFailedTitle"), message: t("toastDecisionFailedMessage"), tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitRule() {
    const ruleErrors: Record<string, string> = {};
    if (!ruleTitle.trim()) ruleErrors.ruleTitle = tv("enterRuleTitle");
    else if (ruleTitle.trim().length < 3) ruleErrors.ruleTitle = tv("ruleTitleMinLength");
    else if (ruleTitle.length > 160) ruleErrors.ruleTitle = tv("ruleTitleTooLong");
    if (!ruleBody.trim()) ruleErrors.ruleBody = tv("enterRuleBody");
    else if (ruleBody.trim().length < 3) ruleErrors.ruleBody = tv("ruleBodyMinLength");
    else if (ruleBody.length > 2000) ruleErrors.ruleBody = tv("ruleBodyTooLong");
    const ruleReasonProblem = reasonError(ruleReason.trim(), "enterRuleReason", "ruleReasonMinLength", "ruleReasonTooLong");
    if (ruleReasonProblem) ruleErrors.ruleReason = ruleReasonProblem;
    setFieldErrors((c) => ({ ...c, ruleTitle: "", ruleBody: "", ruleReason: "", ...ruleErrors }));
    if (Object.keys(ruleErrors).length > 0) {
      setToast({ title: t("toastRuleFixTitle"), message: tv("fixFields"), tone: "warning" });
      return;
    }
    setBusy(true);
    try {
      await createRule(ruleTitle.trim(), ruleBody.trim(), ruleReason.trim());
      setRuleTitle("");
      setRuleBody("");
      setRuleReason("");
      setToast({ title: t("toastRuleCreatedTitle"), message: t("toastRuleCreatedMessage"), tone: "success" });
      await loadPlatform();
    } catch (error) {
      const fields = fieldErrorsOf(error);
      if (Object.keys(fields).length > 0) {
        const mapped: Record<string, string> = {};
        if (fields.title) mapped.ruleTitle = ruleTitle.length > 160 ? tv("ruleTitleTooLong") : tv("enterRuleTitle");
        if (fields.body) mapped.ruleBody = ruleBody.length > 2000 ? tv("ruleBodyTooLong") : tv("enterRuleBody");
        if (fields.reason) mapped.ruleReason = reasonError(ruleReason.trim(), "enterRuleReason", "ruleReasonMinLength", "ruleReasonTooLong") || tv("enterRuleReason");
        setFieldErrors((c) => ({ ...c, ...mapped }));
        setToast({ title: t("toastRuleFixTitle"), message: tv("fixFields"), tone: "warning" });
      } else {
        setToast({ title: t("toastRuleCreateFailedTitle"), message: t("toastRuleCreateFailedMessage"), tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleMember(memberId: number, status: "active" | "suspended") {
    const reason = (reasons[`member-${memberId}`] ?? "").trim();
    const reasonProblem = reasonError(reason, "enterMemberStatusReason", "memberStatusReasonMinLength", "memberStatusReasonTooLong");
    if (reasonProblem || !orgOverview) {
      if (reasonProblem) {
        setFieldErrors((c) => ({ ...c, [`member-${memberId}`]: reasonProblem }));
        setToast({ title: t("toastMemberStatusFixTitle"), message: reasonProblem, tone: "warning" });
      }
      return;
    }
    setFieldErrors((c) => ({ ...c, [`member-${memberId}`]: "" }));
    setBusy(true);
    try {
      await setMemberStatus(orgOverview.organization.id, memberId, status, reason);
      setToast(status === "suspended"
        ? { title: t("toastMemberSuspendedTitle"), message: t("toastMemberSuspendedMessage"), tone: "success" }
        : { title: t("toastMemberReactivatedTitle"), message: t("toastMemberReactivatedMessage"), tone: "success" });
      await loadOrganization(orgOverview.organization.id);
    } catch (error) {
      if (fieldErrorsOf(error).reason) {
        const message = reasonError(reason, "enterMemberStatusReason", "memberStatusReasonMinLength", "memberStatusReasonTooLong") || tv("enterMemberStatusReason");
        setFieldErrors((c) => ({ ...c, [`member-${memberId}`]: message }));
        setToast({ title: t("toastMemberStatusFixTitle"), message, tone: "warning" });
      } else {
        setToast({ title: t("toastMemberStatusFailedTitle"), message: t("toastMemberStatusFailedMessage"), tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  }

  const formatDate = (value: string | null) =>
    value ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "";

  if (user === null) {
    return (
      <section className="rounded-[1.75rem] bg-white p-6">
        <p className="text-sm text-ink/70">{t("loginPrompt")}</p>
        <Link href="/login" className={`${btnPrimary} mt-4`}>
          <PlayIcon className="h-4 w-4" />
          {t("login")}
        </Link>
      </section>
    );
  }

  if (user && !hasAccess) {
    return (
      <section className="rounded-[1.75rem] bg-white p-6">
        <p className="text-sm text-ink/70">{t("noAccess")}</p>
      </section>
    );
  }

  const sections: Array<{ key: Section; label: string; Icon: (props: { className?: string }) => React.JSX.Element; show: boolean }> = [
    { key: "overview", label: t("overview"), Icon: DashboardIcon, show: isPlatform },
    { key: "approvals", label: t("approvals"), Icon: CheckIcon, show: isPlatform },
    { key: "rules", label: t("rules"), Icon: FlagIcon, show: isPlatform },
    { key: "organization", label: t("organization"), Icon: BuildingIcon, show: adminOrgs.length > 0 },
    { key: "audit", label: t("audit"), Icon: ShieldIcon, show: hasAccess },
  ];

  const inputClass =
    "w-full rounded-2xl bg-mist px-4 py-2.5 text-sm text-ink outline-none placeholder:text-ink/45 focus:ring-2 focus:ring-navy/30";

  return (
    <div className="grid gap-5 lg:grid-cols-[15rem_1fr]">
      <aside className="h-fit rounded-[1.75rem] bg-navy p-3 text-white lg:sticky lg:top-24">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label={t("title")}>
          {sections.filter((item) => item.show).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => openSection(item.key)}
              aria-current={section === item.key ? "page" : undefined}
              className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                section === item.key ? "bg-white text-navy" : "text-white/85 hover:bg-white/10"
              }`}
            >
              <item.Icon className="h-4.5 w-4.5 shrink-0" />
              {item.label}
              {item.key === "approvals" && approvals && approvals.length > 0 ? (
                <span className="rounded-full bg-amber-brand px-2 py-0.5 text-[11px] font-bold text-ink">{approvals.length}</span>
              ) : null}
            </button>
          ))}
        </nav>
      </aside>

      <div className="min-w-0">
        {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

        {section === "overview" && isPlatform ? (
          overview ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[
                [t("pendingMentors"), overview.pending.mentors],
                [t("pendingInvestors"), overview.pending.investors],
                [t("pendingOrganizations"), overview.pending.organizations],
                [t("totalUsers"), overview.totals.users],
                [t("totalOrganizations"), overview.totals.organizations],
                [t("totalAudit"), overview.totals.audit_entries],
              ].map(([label, value]) => (
                <article key={String(label)} className="min-h-32 rounded-[1.75rem] bg-white p-5">
                  <p className="text-sm font-medium text-ink/60">{label}</p>
                  <p className="mt-2 font-heading text-3xl font-bold text-navy">{value}</p>
                </article>
              ))}
            </div>
          ) : (
            <DelayedSkeleton><SkelCardGrid count={6} /></DelayedSkeleton>
          )
        ) : null}

        {section === "approvals" && isPlatform ? (
          approvals ? (
            approvals.length === 0 ? (
              <section className="rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("approvalsEmpty")}</section>
            ) : (
              <div className="space-y-4">
                {approvals.map((item) => (
                  <article key={`${item.kind}-${item.id}`} className="rounded-[1.75rem] bg-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-teal-brand">{t(`kind.${item.kind}`)}</p>
                        <h2 className="mt-1 truncate text-lg font-bold text-ink">{item.name}</h2>
                        <p className="mt-0.5 break-all text-sm text-ink/60">{item.email ?? item.description ?? ""}</p>
                        <p className="mt-1 text-xs text-ink/50">{t("requestedAt", { date: formatDate(item.requested_at) })}</p>
                      </div>
                      <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-navy">{t("status.pending")}</span>
                    </div>
                    <input
                      value={reasons[`${item.kind}-${item.id}`] ?? ""}
                      onChange={(event) => { setReasons((current) => ({ ...current, [`${item.kind}-${item.id}`]: event.target.value })); setFieldErrors((c) => ({ ...c, [`${item.kind}-${item.id}`]: "" })); }}
                      placeholder={t("reasonPlaceholder")}
                      className={`${inputClass} mt-4 ${fieldErrors[`${item.kind}-${item.id}`] ? inputErrorRing : ""}`}
                      aria-label={t("reasonPlaceholder")}
                      aria-invalid={Boolean(fieldErrors[`${item.kind}-${item.id}`])}
                    />
                    <FieldError message={fieldErrors[`${item.kind}-${item.id}`]} />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" disabled={busy} onClick={() => decide(item, "approve")} className={btnPrimary}>
                        <CheckIcon className="h-4 w-4" />
                        {t("approve")}
                      </button>
                      <button type="button" disabled={busy} onClick={() => decide(item, "reject")} className={btnOutline}>
                        {t("reject")}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          ) : (
            <DelayedSkeleton><SkelCardGrid count={3} /></DelayedSkeleton>
          )
        ) : null}

        {section === "rules" && isPlatform ? (
          <div className="space-y-4">
            {rules ? (
              rules.length === 0 ? (
                <section className="rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("rulesEmpty")}</section>
              ) : (
                rules.map((rule) => (
                  <article key={rule.id} className="rounded-[1.75rem] bg-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <h2 className="text-lg font-bold text-ink">{rule.title}</h2>
                      <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-navy">
                        {t(`status.${rule.status === "archived" ? "archived" : "active"}`)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-ink/70">{rule.body}</p>
                    {rule.status === "active" ? (
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <input
                          value={reasons[`rule-${rule.id}`] ?? ""}
                          onChange={(event) => { setReasons((current) => ({ ...current, [`rule-${rule.id}`]: event.target.value })); setFieldErrors((c) => ({ ...c, [`rule-${rule.id}`]: "" })); }}
                          placeholder={t("reasonPlaceholder")}
                          className={`${inputClass} min-w-56 flex-1 ${fieldErrors[`rule-${rule.id}`] ? inputErrorRing : ""}`}
                          aria-label={t("reasonPlaceholder")}
                          aria-invalid={Boolean(fieldErrors[`rule-${rule.id}`])}
                        />
                        <button
                          type="button"
                          disabled={busy}
                          className={btnOutline}
                          onClick={async () => {
                            const reason = (reasons[`rule-${rule.id}`] ?? "").trim();
                            const reasonProblem = reasonError(reason, "enterArchiveRuleReason", "archiveRuleReasonMinLength", "archiveRuleReasonTooLong");
                            if (reasonProblem) {
                              setFieldErrors((c) => ({ ...c, [`rule-${rule.id}`]: reasonProblem }));
                              setToast({ title: t("toastArchiveRuleFixTitle"), message: reasonProblem, tone: "warning" });
                              return;
                            }
                            setBusy(true);
                            try {
                              await archiveRule(rule.id, reason);
                              setToast({ title: t("toastRuleArchivedTitle"), message: t("toastRuleArchivedMessage"), tone: "success" });
                              await loadPlatform();
                            } catch (error) {
                              if (fieldErrorsOf(error).reason) {
                                const message = reasonError(reason, "enterArchiveRuleReason", "archiveRuleReasonMinLength", "archiveRuleReasonTooLong") || tv("enterArchiveRuleReason");
                                setFieldErrors((c) => ({ ...c, [`rule-${rule.id}`]: message }));
                                setToast({ title: t("toastArchiveRuleFixTitle"), message, tone: "warning" });
                              } else {
                                setToast({ title: t("toastRuleArchiveFailedTitle"), message: t("toastRuleArchiveFailedMessage"), tone: "error" });
                              }
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          {t("archiveRule")}
                        </button>
                        <FieldError message={fieldErrors[`rule-${rule.id}`]} />
                      </div>
                    ) : null}
                  </article>
                ))
              )
            ) : (
              <DelayedSkeleton><SkelCardGrid count={3} /></DelayedSkeleton>
            )}
            <section className="rounded-[1.75rem] bg-white p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                <SettingsIcon className="h-5 w-5 text-navy" />
                {t("addRule")}
              </h2>
              <div className="mt-4 space-y-1">
                <input value={ruleTitle} onChange={(event) => { setRuleTitle(event.target.value); setFieldErrors((c) => ({ ...c, ruleTitle: "" })); }} placeholder={t("ruleTitlePlaceholder")} className={`${inputClass} ${fieldErrors.ruleTitle ? inputErrorRing : ""}`} aria-label={t("ruleTitlePlaceholder")} aria-invalid={Boolean(fieldErrors.ruleTitle)} />
                <FieldError message={fieldErrors.ruleTitle} />
                <textarea value={ruleBody} onChange={(event) => { setRuleBody(event.target.value); setFieldErrors((c) => ({ ...c, ruleBody: "" })); }} placeholder={t("ruleBodyPlaceholder")} className={`${inputClass} min-h-24 ${fieldErrors.ruleBody ? inputErrorRing : ""}`} aria-label={t("ruleBodyPlaceholder")} aria-invalid={Boolean(fieldErrors.ruleBody)} />
                <FieldError message={fieldErrors.ruleBody} />
                <input value={ruleReason} onChange={(event) => { setRuleReason(event.target.value); setFieldErrors((c) => ({ ...c, ruleReason: "" })); }} placeholder={t("reasonPlaceholder")} className={`${inputClass} ${fieldErrors.ruleReason ? inputErrorRing : ""}`} aria-label={t("reasonPlaceholder")} aria-invalid={Boolean(fieldErrors.ruleReason)} />
                <FieldError message={fieldErrors.ruleReason} />
                <button type="button" disabled={busy} onClick={submitRule} className={btnPrimary}>{t("addRule")}</button>
              </div>
            </section>
          </div>
        ) : null}

        {section === "organization" ? (
          orgOverview ? (
            <div className="space-y-4">
              <article className="rounded-[1.75rem] bg-white p-5 sm:p-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                  <BuildingIcon className="h-5 w-5 text-navy" />
                  {orgOverview.organization.name}
                </h2>
                <p className="mt-2 text-sm leading-6 text-ink/70">{t("scopeNote")}</p>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {[
                    [t("members"), orgOverview.counts.members],
                    [t("paths"), orgOverview.counts.paths],
                    [t("cohorts"), orgOverview.counts.cohorts],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-2xl bg-mist px-3 py-4">
                      <p className="font-heading text-2xl font-bold text-navy">{value}</p>
                      <p className="mt-1 text-xs font-medium text-ink/60">{label}</p>
                    </div>
                  ))}
                </div>
              </article>
              <article className="rounded-[1.75rem] bg-white p-5 sm:p-6">
                <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                  <UsersIcon className="h-5 w-5 text-navy" />
                  {t("members")}
                </h2>
                <ul className="mt-4 space-y-3">
                  {orgOverview.members.map((member) => (
                    <li key={member.id} className="rounded-2xl bg-mist p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{member.user?.name}</p>
                          <p className="break-all text-xs text-ink/55">{member.user?.email}</p>
                        </div>
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-navy">
                          {roles(member.membership_role === "organization_admin" ? "organization_admin" : member.membership_role)} · {t(`status.${member.status === "suspended" ? "suspended" : member.status === "pending" ? "pending" : "active"}`)}
                        </span>
                      </div>
                      {member.user && member.user.id !== user?.id ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input
                            value={reasons[`member-${member.id}`] ?? ""}
                            onChange={(event) => { setReasons((current) => ({ ...current, [`member-${member.id}`]: event.target.value })); setFieldErrors((c) => ({ ...c, [`member-${member.id}`]: "" })); }}
                            placeholder={t("memberReasonPlaceholder")}
                            className={`${inputClass} min-w-48 flex-1 bg-white ${fieldErrors[`member-${member.id}`] ? inputErrorRing : ""}`}
                            aria-label={t("memberReasonPlaceholder")}
                            aria-invalid={Boolean(fieldErrors[`member-${member.id}`])}
                          />
                          <button
                            type="button"
                            disabled={busy}
                            className={btnOutline}
                            onClick={() => toggleMember(member.id, member.status === "suspended" ? "active" : "suspended")}
                          >
                            {member.status === "suspended" ? t("memberReactivate") : t("memberSuspend")}
                          </button>
                          <FieldError message={fieldErrors[`member-${member.id}`]} />
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          ) : (
            <DelayedSkeleton><SkelCardGrid count={2} /></DelayedSkeleton>
          )
        ) : null}

        {section === "audit" ? (
          audit ? (
            audit.length === 0 ? (
              <section className="rounded-[1.75rem] bg-white p-6 text-sm text-ink/70">{t("auditEmpty")}</section>
            ) : (
              <ol className="space-y-3">
                {audit.map((entry) => (
                  <li key={entry.id} className="rounded-[1.75rem] bg-white p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-ink">
                        {t(`action.${KNOWN_ACTIONS.has(entry.action) ? entry.action : "other"}`)}
                      </h2>
                      <time className="text-xs text-ink/50">{formatDate(entry.created_at)}</time>
                    </div>
                    <p className="mt-1.5 flex flex-wrap gap-2 text-xs font-medium text-ink/60">
                      <span>{t("actor", { name: entry.actor ?? "—" })}</span>
                      <span className="rounded-full bg-mist px-2.5 py-0.5 font-semibold text-navy">
                        {t(`context.${entry.acting_context?.type === "platform" ? "platform" : entry.acting_context?.type === "organization" ? "organization" : entry.acting_context?.type === "role" ? "role" : "personal"}`)}
                      </span>
                      {entry.subject_type ? <span>{entry.subject_type} #{entry.subject_id}</span> : null}
                    </p>
                    {entry.reason ? <p className="mt-2 text-sm leading-6 text-ink/75">{t("reason", { reason: entry.reason })}</p> : null}
                  </li>
                ))}
              </ol>
            )
          ) : (
            <DelayedSkeleton>
              <div className="space-y-3" aria-hidden>
                {[0, 1, 2].map((index) => (
                  <div key={index} className="min-h-28 rounded-[1.75rem] bg-white p-5">
                    <SkelBar className="h-4 w-56 max-w-full" />
                    <SkelBar className="mt-3 h-3 w-40 max-w-full" />
                    <SkelBar className="mt-3 h-3.5 w-3/4" />
                  </div>
                ))}
              </div>
            </DelayedSkeleton>
          )
        ) : null}
      </div>
    </div>
  );
}
