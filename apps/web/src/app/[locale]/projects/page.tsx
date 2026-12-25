"use client";

import { ProjectsShell } from "@/components/skeletons";
import { readPageCache, writePageCache } from "@/lib/page-cache";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowLeftIcon, CheckIcon, FlagIcon, PlusIcon, ShieldIcon } from "@/components/icons";
import { SOURCE_TARGETS, useNavigationSource } from "@/lib/navigation-context";
import { fetchMe, type CurrentUser } from "@/lib/auth";
import { InvestorPipeline } from "@/components/investor-pipeline";
import { FieldError, Toast, inputErrorRing } from "@/components/feedback";
import { fieldErrorsOf } from "@/lib/api-error";
import {
  acceptMentor, addEvidence, addFeedback, confirmEvidence, createProject, fetchProject,
  fetchProjects, resolveFeedback, updateProject, type Project, type ProjectLists,
} from "@/lib/projects";

const PROFILE_FIELDS = ["problem", "target_customer", "solution", "business_model", "funding_ask"] as const;

export default function ProjectsPage() {
  const t = useTranslations("projects");
  const learningT = useTranslations("learning");
  const source = useNavigationSource();
  const tv = useTranslations("validation");
  const cached = readPageCache<{ user: CurrentUser | null; lists: ProjectLists | null; selected: Project | null }>("projects");
  const [user, setUser] = useState<CurrentUser | null>(cached?.user ?? null);
  const [lists, setLists] = useState<ProjectLists | null>(cached?.lists ?? null);
  const [selected, setSelected] = useState<Project | null>(cached?.selected ?? null);
  const [name, setName] = useState("");
  const [evidenceTitle, setEvidenceTitle] = useState("");
  const [feedbackBody, setFeedbackBody] = useState("");
  const [profile, setProfile] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(Boolean(cached));

  const open = useCallback(async (id: number) => {
    const project = await fetchProject(id);
    setSelected(project);
    const prev = readPageCache<{ user: CurrentUser | null; lists: ProjectLists | null; selected: Project | null }>("projects");
    if (prev) writePageCache("projects", { ...prev, selected: project });
    setProfile(Object.fromEntries(PROFILE_FIELDS.map((f) => [f, project[f] ?? ""])));
  }, []);

  const refresh = useCallback(async (keepId?: number) => {
    const me = await fetchMe();
    setUser(me);
    if (me) {
      const data = await fetchProjects();
      setLists(data);
      writePageCache("projects", { user: me, lists: data, selected: null });
      const first = keepId ?? data.mine[0]?.id ?? data.invited_to_mentor[0]?.id ?? data.public_founder_ready[0]?.id;
      if (first) await open(first);
    }
    setLoaded(true);
  }, [open]);

  useEffect(() => { refresh().catch(() => setLoaded(true)); }, [refresh]);

  // Field-specific validation copy for every project form field, shared by
  // client checks and API 422 mapping so a field never shows a generic
  // "required/invalid" message.
  function fieldMessage(key: string, value = ""): string {
    const tooLong = (limit: number) => value.length > limit;
    switch (key) {
      case "name": return tooLong(255) ? tv("projectNameTooLong") : tv("enterProjectName");
      case "problem": return tv("enterProjectProblem");
      case "target_customer": return tv("enterProjectTargetCustomer");
      case "solution": return tv("enterProjectSolution");
      case "business_model": return tv("enterProjectBusinessModel");
      case "funding_ask": return tooLong(255) ? tv("projectFundingAskTooLong") : tv("enterProjectFundingAsk");
      case "title": return tooLong(255) ? tv("evidenceTitleTooLong") : tv("enterEvidenceTitle");
      case "body": return tv("enterMentorFeedback");
      default: return tv("enterProjectName");
    }
  }
  type ToastSpec = {
    successTitle: string; successMessage: string;
    errorTitle: string; errorMessage: string; fixTitle?: string;
  };
  async function act(action: () => Promise<unknown>, spec: ToastSpec) {
    try {
      await action();
      setFieldErrors({});
      setToast({ title: spec.successTitle, message: spec.successMessage, tone: "success" });
      await refresh(selected?.id);
    } catch (error) {
      const fields = fieldErrorsOf(error);
      if (Object.keys(fields).length > 0) {
        const values: Record<string, string> = { name, title: evidenceTitle, body: feedbackBody, ...profile };
        setFieldErrors(Object.fromEntries(Object.keys(fields).map((k) => [k, fieldMessage(k, values[k] ?? "")])));
        setToast({ title: spec.fixTitle ?? t("toastProjectFixTitle"), message: tv("fixFields"), tone: "warning" });
      } else {
        setToast({ title: spec.errorTitle, message: spec.errorMessage, tone: "error" });
      }
    }
  }
  function requireField(key: string, value: string, maxLength?: number): boolean {
    if (value.trim() && !(maxLength && value.length > maxLength)) {
      setFieldErrors((c) => ({ ...c, [key]: "" }));
      return true;
    }
    const message = fieldMessage(key, value);
    setFieldErrors((c) => ({ ...c, [key]: message }));
    setToast({ title: t("toastProjectFixTitle"), message, tone: "warning" });
    return false;
  }
  function saveProjectProfile() {
    if (!selected) return;
    const errors: Record<string, string> = {};
    for (const f of PROFILE_FIELDS) {
      const value = profile[f] ?? "";
      if (!value.trim() || (f === "funding_ask" && value.length > 255)) errors[f] = fieldMessage(f, value);
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors((c) => ({ ...c, ...errors }));
      setToast({ title: t("toastProjectProfileFixTitle"), message: tv("fixFields"), tone: "warning" });
      return;
    }
    act(() => updateProject(selected.id, profile), {
      successTitle: t("toastProjectProfileSavedTitle"), successMessage: t("saved"),
      errorTitle: t("toastProjectProfileSaveFailedTitle"), errorMessage: t("toastProjectProfileSaveFailedMessage"),
      fixTitle: t("toastProjectProfileFixTitle"),
    });
  }

  if (!loaded) {
    return (
      <ProjectsShell
        copy={{
          title: t("title"),
          subtitle: t("subtitle"),
          sectionTitles: [t("mine"), t("pitching"), t("invited"), t("publicReady")],
          createPlaceholder: t("projectNamePlaceholder"),
          createLabel: t("create"),
        }}
      />
    );
  }

  const sections: Array<[string, Project[]]> = lists ? [
    [t("mine"), lists.mine], [t("pitching"), lists.pitching],
    [t("invited"), lists.invited_to_mentor], [t("publicReady"), lists.public_founder_ready],
  ] : [];
  const isMember = !!user && !!selected?.members?.some((m) => m.user_id === user.id);
  const mentorLink = user ? selected?.mentors?.find((m) => m.mentor_user_id === user.id) : undefined;
  const gate = selected?.gate;

  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      {source ? (
        <Link href={SOURCE_TARGETS[source].href} className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy">
          <ArrowLeftIcon className="h-4 w-4" />
          {learningT(SOURCE_TARGETS[source].labelKey)}
        </Link>
      ) : null}
      <h1 className="text-2xl font-bold text-ink sm:text-3xl">{t("title")}</h1>
      <p className="mt-1 text-sm text-ink/60">{t("subtitle")}</p>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      {!user ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <p className="text-sm text-ink/70">{t("loginPrompt")}</p>
          <Link href="/login" className="mt-4 inline-block rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">{t("login")}</Link>
        </section>
      ) : (
        <>
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {sections.map(([label, projects]) => (
              <section key={label} className="rounded-[1.75rem] bg-white p-5">
                <h2 className="text-sm font-bold uppercase tracking-wide text-navy">{label}</h2>
                {projects.length === 0 ? <p className="mt-3 text-sm text-ink/50">{t("empty")}</p> : projects.map((p) => (
                  <button key={p.id} type="button" onClick={() => open(p.id).catch(() => setToast({ title: t("toastProjectOpenFailedTitle"), message: t("toastProjectOpenFailedMessage"), tone: "error" }))}
                    className={`mt-3 block w-full rounded-3xl p-4 text-left ${selected?.id === p.id ? "bg-navy text-white" : "bg-mist text-ink"}`}>
                    <span className="font-heading font-bold">{p.name}</span>
                    <span className="mt-1 block text-xs opacity-70">{t(`stage.${p.stage}`)}{p.organization ? ` · ${p.organization.name}` : ""}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>

          <form className="mt-4 rounded-[1.75rem] bg-white p-5" noValidate
            onSubmit={(e) => { e.preventDefault(); if (requireField("name", name, 255)) act(async () => { const p = await createProject(name.trim()); setName(""); await open(p.id); }, {
              successTitle: t("toastProjectCreatedTitle"), successMessage: t("created"),
              errorTitle: t("toastProjectCreateFailedTitle"), errorMessage: t("toastProjectCreateFailedMessage"),
            }); }}>
            <div className="flex flex-wrap gap-3">
              <input value={name} onChange={(e) => { setName(e.target.value); if (fieldErrors.name) setFieldErrors((c) => ({ ...c, name: "" })); }} placeholder={t("projectNamePlaceholder")} aria-invalid={Boolean(fieldErrors.name)}
                className={`min-w-0 flex-1 rounded-full bg-mist px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-navy/30 sm:min-w-64 ${fieldErrors.name ? inputErrorRing : ""}`} />
              <button className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white"><PlusIcon className="h-4 w-4" />{t("create")}</button>
            </div>
            <FieldError message={fieldErrors.name} />
          </form>
        </>
      )}

      {selected ? (
        <section className="mt-6 rounded-[1.75rem] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-ink">{selected.name}</h2>
              <p className="mt-1 max-w-2xl text-sm text-ink/70">{selected.summary}</p>
            </div>
            <span className={`rounded-full px-4 py-2 text-sm font-bold ${gate?.passed ? "bg-amber-brand text-ink" : "bg-mist text-navy"}`}>
              {gate?.passed ? t("gatePassed") : t("gateClosed")}
            </span>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl bg-mist p-5">
              <h3 className="font-bold text-navy">{t("gate")}</h3>
              <ul className="mt-3 space-y-3">
                {gate?.criteria.map((c) => (
                  <li key={c.key} className="rounded-2xl bg-white p-4">
                    <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <span className={`grid h-5 w-5 place-items-center rounded-full text-xs text-white ${c.passed ? "bg-teal-brand" : "bg-ink/25"}`}>{c.passed ? "✓" : "·"}</span>
                      {t(`criteria.${c.key}`)}
                    </p>
                    {!c.passed && c.next_action ? <p className="mt-1 pl-7 text-sm text-ink/60">{t(`nextAction.${c.next_action}`)}</p> : null}
                  </li>
                ))}
              </ul>
              {gate && !gate.passed && gate.next_missing ? (
                <p className="mt-4 text-sm font-medium text-navy">{t("nextMissing")}: {t(`criteria.${gate.next_missing.key}`)}</p>
              ) : null}

              {isMember ? (
                <form className="mt-5 space-y-1" noValidate onSubmit={(e) => { e.preventDefault(); saveProjectProfile(); }}>
                  {PROFILE_FIELDS.map((f) => (
                    <label key={f} className="block text-sm font-medium text-ink">{t(`fields.${f}`)}
                      <textarea value={profile[f] ?? ""} onChange={(e) => { setProfile({ ...profile, [f]: e.target.value }); if (fieldErrors[f]) setFieldErrors((c) => ({ ...c, [f]: "" })); }} rows={2} placeholder={t("fieldPlaceholder")} aria-invalid={Boolean(fieldErrors[f])}
                        className={`mt-1 w-full rounded-2xl bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-navy/30 ${fieldErrors[f] ? inputErrorRing : ""}`} />
                      <FieldError message={fieldErrors[f]} />
                    </label>
                  ))}
                  <button className="inline-flex items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"><CheckIcon className="h-4 w-4" />{t("saveProfile")}</button>
                </form>
              ) : (
                <dl className="mt-5 space-y-3">
                  {PROFILE_FIELDS.map((f) => selected[f] ? (
                    <div key={f}><dt className="text-xs font-bold uppercase tracking-wide text-navy">{t(`fields.${f}`)}</dt>
                    <dd className="text-sm text-ink/80">{selected[f]}</dd></div>
                  ) : null)}
                </dl>
              )}
            </div>

            <div className="space-y-6">
              <div className="rounded-3xl bg-mist p-5">
                <h3 className="font-bold text-navy">{t("evidence")}</h3>
                <ul className="mt-3 space-y-3">
                  {selected.evidence?.map((e) => (
                    <li key={e.id} className="rounded-2xl bg-white p-4">
                      <p className="text-sm font-semibold text-ink">{e.title}</p>
                      {e.description ? <p className="mt-1 text-sm text-ink/60">{e.description}</p> : null}
                      <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className={`rounded-full px-2.5 py-1 font-semibold ${e.trust_label === "self_declared" ? "bg-mist text-ink/60" : "bg-teal-brand/10 text-teal-brand"}`}>
                          {t(`trust.${e.trust_label}`)}
                        </span>
                        {e.confirmed_by ? <span className="text-teal-brand">{t("confirmed")}: {e.confirmed_by.name}</span> : null}
                      </p>
                      {user && !isMember && e.trust_label === "self_declared" ? (
                        <button type="button" onClick={() => act(() => confirmEvidence(selected.id, e.id), {
                            successTitle: t("toastEvidenceConfirmedTitle"), successMessage: t("toastEvidenceConfirmedMessage"),
                            errorTitle: t("toastEvidenceConfirmFailedTitle"), errorMessage: t("toastEvidenceConfirmFailedMessage"),
                          })}
                          className="mt-3 rounded-full bg-teal-brand px-3 py-1.5 text-xs font-semibold text-white"><ShieldIcon className="h-4 w-4" />{t("confirmEvidence")}</button>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {isMember ? (
                  <form className="mt-4" noValidate onSubmit={(ev) => { ev.preventDefault(); if (requireField("title", evidenceTitle, 255)) act(async () => { await addEvidence(selected.id, evidenceTitle.trim()); setEvidenceTitle(""); }, {
                      successTitle: t("toastEvidenceAddedTitle"), successMessage: t("evidenceAdded"),
                      errorTitle: t("toastEvidenceAddFailedTitle"), errorMessage: t("toastEvidenceAddFailedMessage"),
                    }); }}>
                    <div className="flex gap-2">
                      <input value={evidenceTitle} onChange={(e) => { setEvidenceTitle(e.target.value); if (fieldErrors.title) setFieldErrors((c) => ({ ...c, title: "" })); }} placeholder={t("evidenceTitlePlaceholder")} aria-invalid={Boolean(fieldErrors.title)}
                        className={`min-w-0 flex-1 rounded-full bg-white px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-navy/30 ${fieldErrors.title ? inputErrorRing : ""}`} />
                      <button className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"><PlusIcon className="h-4 w-4" />{t("addEvidence")}</button>
                    </div>
                    <FieldError message={fieldErrors.title} />
                  </form>
                ) : null}
              </div>

              <div className="rounded-3xl bg-mist p-5">
                <h3 className="font-bold text-navy">{t("feedback")}</h3>
                {mentorLink?.status === "invited" ? (
                  <button type="button" onClick={() => act(() => acceptMentor(selected.id), {
                    successTitle: t("toastMentorAcceptedTitle"), successMessage: t("accepted"),
                    errorTitle: t("toastMentorAcceptFailedTitle"), errorMessage: t("toastMentorAcceptFailedMessage"),
                  })}
                    className="mt-3 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white"><CheckIcon className="h-4 w-4" />{t("acceptMentor")}</button>
                ) : null}
                <ul className="mt-3 space-y-3">
                  {selected.feedback?.map((f) => (
                    <li key={f.id} className="rounded-2xl bg-white p-4">
                      <p className="text-sm text-ink/80">{f.body}</p>
                      <p className="mt-1 text-xs text-ink/50">{f.author?.name} · {t(`feedbackKind.${f.kind}`)} · {t(`feedbackStatus.${f.status}`)}</p>
                      {f.kind === "revision_required" && f.status === "open" && (isMember || mentorLink?.status === "active") ? (
                        <button type="button" onClick={() => act(() => resolveFeedback(selected.id, f.id), {
                            successTitle: t("toastFeedbackResolvedTitle"), successMessage: t("toastFeedbackResolvedMessage"),
                            errorTitle: t("toastFeedbackResolveFailedTitle"), errorMessage: t("toastFeedbackResolveFailedMessage"),
                          })}
                          className="mt-2 rounded-full bg-teal-brand px-3 py-1.5 text-xs font-semibold text-white">{t("resolve")}</button>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {mentorLink?.status === "active" ? (
                  <div className="mt-4 space-y-2">
                    <textarea value={feedbackBody} onChange={(e) => { setFeedbackBody(e.target.value); if (fieldErrors.body) setFieldErrors((c) => ({ ...c, body: "" })); }} rows={3} placeholder={t("feedbackPlaceholder")} aria-invalid={Boolean(fieldErrors.body)}
                      className={`w-full rounded-2xl bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-navy/30 ${fieldErrors.body ? inputErrorRing : ""}`} />
                    <FieldError message={fieldErrors.body} />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => { if (requireField("body", feedbackBody)) act(async () => { await addFeedback(selected.id, "pitch_ready", feedbackBody.trim()); setFeedbackBody(""); }, {
                          successTitle: t("toastFeedbackSentTitle"), successMessage: t("toastPitchReadySentMessage"),
                          errorTitle: t("toastFeedbackSendFailedTitle"), errorMessage: t("toastFeedbackSendFailedMessage"),
                        }); }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white"><FlagIcon className="h-4 w-4" />{t("pitchReady")}</button>
                      <button type="button" onClick={() => { if (requireField("body", feedbackBody)) act(async () => { await addFeedback(selected.id, "revision_required", feedbackBody.trim()); setFeedbackBody(""); }, {
                          successTitle: t("toastFeedbackSentTitle"), successMessage: t("toastRevisionFeedbackSentMessage"),
                          errorTitle: t("toastFeedbackSendFailedTitle"), errorMessage: t("toastFeedbackSendFailedMessage"),
                        }); }}
                        className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy">{t("requestRevision")}</button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="rounded-3xl bg-navy p-5 text-white">
                <h3 className="font-bold">{t("brewbaseTitle")}</h3>
                <p className="mt-1 text-sm text-white/80">{t("brewbaseBody")}</p>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {user ? <InvestorPipeline user={user} projectId={selected?.id} /> : null}
      {user ? <InvestorPipeline user={user} discoverOnly /> : null}
    </main>
  );
}
