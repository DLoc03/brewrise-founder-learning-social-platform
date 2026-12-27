"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { fetchMe } from "@/lib/auth";
import { addCredential, fetchProfile, isProfileOwner, updateProfile, type PublicProfile } from "@/lib/profile";
import { CheckIcon, PencilIcon, PlusIcon } from "./icons";
import { Select, btnOutline, btnPrimary } from "./ui";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { fieldErrorsOf } from "@/lib/api-error";

const inputClass =
  "mt-1.5 w-full rounded-2xl bg-white px-4 py-3 text-sm text-ink outline-none ring-navy/30 placeholder:text-ink/45 focus:ring-2";

/**
 * Owner-only edit island (headline / introduction / visibility).
 * Rendered by the server page only when is_owner && can_edit, so a
 * visitor never sees edit controls. Saving PATCHes then refreshes the
 * SSR profile behind the success message.
 */
export function ProfileEditForm({ profile }: { profile: PublicProfile }) {
  const t = useTranslations("profile");
  const tv = useTranslations("validation");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [headline, setHeadline] = useState(profile.headline ?? "");
  const [introduction, setIntroduction] = useState(profile.introduction ?? "");
  const knownVisibility = ["public", "private", "members", "members_only"];
  const [visibility, setVisibility] = useState(
    profile.visibility === "members_only"
      ? "members"
      : profile.visibility && knownVisibility.includes(profile.visibility)
        ? profile.visibility
        : "public",
  );
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const visibilityOptions = [
    { value: "public", label: t("visibility.public") },
    { value: "members", label: t("visibility.members") },
    { value: "private", label: t("visibility.private") },
  ];

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (headline.length > 255) errors.headline = tv("headlineTooLong");
    if (introduction.length > 5000) errors.introduction = tv("introductionTooLong");
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setToast({ title: t("toastProfileFixTitle"), message: tv("fixFields"), tone: "warning" });
      return;
    }
    setSaving(true);
    setToast(null);
    try {
      await updateProfile(profile.id, {
        headline: headline.trim() || null,
        introduction: introduction.trim() || null,
        visibility,
      });
      setToast({ title: t("toastProfileSavedTitle"), message: t("saved"), tone: "success" });
      setOpen(false);
      router.refresh();
    } catch (error) {
      const fields = fieldErrorsOf(error);
      if (Object.keys(fields).length > 0) {
        const specific: Record<string, string> = {
          headline: tv("headlineTooLong"),
          introduction: tv("introductionTooLong"),
          visibility: tv("checkProfileVisibility"),
        };
        setFieldErrors(Object.fromEntries(Object.keys(fields).map((k) => [k, specific[k] ?? tv("headlineTooLong")])));
        setToast({ title: t("toastProfileFixTitle"), message: tv("fixFields"), tone: "warning" });
      } else {
        setToast({ title: t("toastProfileSaveFailedTitle"), message: t("toastProfileSaveFailedMessage"), tone: "error" });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className={`${btnPrimary} min-h-11 px-5`}
      >
        <PencilIcon className="h-4 w-4" />
        {t("edit")}
      </button>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      {open ? (
        <form
          onSubmit={save}
          className="mt-4 space-y-1 rounded-[1.75rem] bg-mist p-5" noValidate
          aria-label={t("editTitle")}
        >
          <h2 className="text-lg font-bold text-ink">{t("editTitle")}</h2>
          <label className="block text-sm font-medium text-ink">
            {t("headline")}
            <input
              value={headline}
              onChange={(event) => { setHeadline(event.target.value); if (fieldErrors.headline) setFieldErrors((c) => ({ ...c, headline: "" })); }}
              placeholder={t("headlinePlaceholder")}
              maxLength={255}
              aria-invalid={Boolean(fieldErrors.headline)}
              className={`${inputClass} ${fieldErrors.headline ? inputErrorRing : ""}`}
            />
            <FieldError message={fieldErrors.headline} />
          </label>
          <label className="block text-sm font-medium text-ink">
            {t("introduction")}
            <textarea
              value={introduction}
              onChange={(event) => { setIntroduction(event.target.value); if (fieldErrors.introduction) setFieldErrors((c) => ({ ...c, introduction: "" })); }}
              placeholder={t("introductionPlaceholder")}
              rows={5}
              aria-invalid={Boolean(fieldErrors.introduction)}
              className={`${inputClass} ${fieldErrors.introduction ? inputErrorRing : ""}`}
            />
            <FieldError message={fieldErrors.introduction} />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-ink">{t("visibilityLabel")}</span>
            <Select
              ariaLabel={t("visibilityLabel")}
              value={visibility}
              onChange={setVisibility}
              options={visibilityOptions}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className={btnPrimary}>
              <CheckIcon className="h-4 w-4" />
              {t("save")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={btnOutline}>
              {t("cancel")}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

/**
 * Owner-only external-credential form. Credentials land self-declared;
 * the note says so up front so the label never reads as verified.
 */
export function ProfileAddCredential({ userId }: { userId: number }) {
  const t = useTranslations("profile");
  const tv = useTranslations("validation");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [issuer, setIssuer] = useState("");
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!title.trim()) errors.title = tv("enterCredentialTitle");
    else if (title.length > 255) errors.title = tv("credentialTitleTooLong");
    if (!issuer.trim()) errors.issuer = tv("enterCredentialIssuer");
    else if (issuer.length > 255) errors.issuer = tv("credentialIssuerTooLong");
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setToast({ title: t("toastCredentialFixTitle"), message: tv("fixFields"), tone: "warning" });
      return;
    }
    setSaving(true);
    setToast(null);
    try {
      await addCredential(userId, { title: title.trim(), issuer: issuer.trim() });
      setTitle("");
      setIssuer("");
      setToast({ title: t("toastCredentialAddedTitle"), message: t("credentialAdded"), tone: "success" });
      router.refresh();
    } catch (error) {
      const fields = fieldErrorsOf(error);
      if (Object.keys(fields).length > 0) {
        setFieldErrors(Object.fromEntries(Object.keys(fields).map((k) => [k,
          k === "issuer"
            ? (issuer.trim() ? tv("credentialIssuerTooLong") : tv("enterCredentialIssuer"))
            : (title.trim() ? tv("credentialTitleTooLong") : tv("enterCredentialTitle")),
        ])));
        setToast({ title: t("toastCredentialFixTitle"), message: tv("fixFields"), tone: "warning" });
      } else {
        setToast({ title: t("toastCredentialAddFailedTitle"), message: t("toastCredentialAddFailedMessage"), tone: "error" });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="mt-5 rounded-3xl bg-mist p-5" aria-label={t("addCredential")}>
      <h3 className="font-bold text-navy">{t("addCredential")}</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium text-ink">
          {t("credentialTitle")}
          <input
            value={title}
            onChange={(event) => { setTitle(event.target.value); if (fieldErrors.title) setFieldErrors((c) => ({ ...c, title: "" })); }}
            placeholder={t("credentialTitlePlaceholder")}
            aria-invalid={Boolean(fieldErrors.title)}
            className={`${inputClass} bg-white ${fieldErrors.title ? inputErrorRing : ""}`}
          />
          <FieldError message={fieldErrors.title} />
        </label>
        <label className="block text-sm font-medium text-ink">
          {t("credentialIssuer")}
          <input
            value={issuer}
            onChange={(event) => { setIssuer(event.target.value); if (fieldErrors.issuer) setFieldErrors((c) => ({ ...c, issuer: "" })); }}
            placeholder={t("credentialIssuerPlaceholder")}
            aria-invalid={Boolean(fieldErrors.issuer)}
            className={`${inputClass} bg-white ${fieldErrors.issuer ? inputErrorRing : ""}`}
          />
          <FieldError message={fieldErrors.issuer} />
        </label>
      </div>
      <p className="mt-3 text-xs leading-5 text-ink/55">{t("credentialNote")}</p>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
      <button type="submit" disabled={saving} className={`${btnPrimary} mt-4`}>
        <PlusIcon className="h-4 w-4" />
        {t("addCredential")}
      </button>
    </form>
  );
}

/**
 * Owner controls with a client-side safety net. The server page renders
 * this whenever the profile might be the visitor's own; when SSR already
 * confirmed ownership the edit form shows immediately. Otherwise the
 * signed-in user is checked in the browser (same-origin request, session
 * always recognized) and the form appears only on an exact id match —
 * guests and other users never see edit controls.
 */
export function ProfileOwnerControls({
  profile,
  initialCanEdit,
  hint,
}: {
  profile: PublicProfile;
  initialCanEdit: boolean;
  hint: string;
}) {
  const [ownerProfile, setOwnerProfile] = useState<PublicProfile | null>(
    initialCanEdit ? profile : null,
  );

  useEffect(() => {
    if (initialCanEdit) return;
    let cancelled = false;
    void (async () => {
      const me = await fetchMe();
      if (cancelled || !isProfileOwner(me?.id, profile.id)) return;
      const result = await fetchProfile(profile.id);
      if (!cancelled && result.status === "ok" && result.profile.can_edit) {
        setOwnerProfile(result.profile);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialCanEdit, profile.id]);

  if (!ownerProfile) return null;
  return (
    <div className="mt-4">
      <ProfileEditForm profile={ownerProfile} />
      <p className="mt-2 text-xs text-ink/55">{hint}</p>
    </div>
  );
}
