"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { login } from "@/lib/auth";
import { FieldError, Toast, inputErrorRing } from "@/components/feedback";
export default function LoginPage() {
  const t = useTranslations("admin");
  const tv = useTranslations("validation");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState(false);
  const [fixToast, setFixToast] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(false); setFixToast(false);
    const errors: Record<string, string> = {};
    if (!email.trim()) errors.email = tv("enterEmail");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = tv("enterValidEmail");
    else if (email.length > 190) errors.email = tv("emailTooLong");
    if (!secret) errors.secret = tv("enterPassword");
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) { setFixToast(true); return; }
    try { await login(email.trim(), secret); router.push("/"); router.refresh(); } catch { setError(true); }
  }
  const inputClass = "w-full rounded-2xl bg-mist px-4 py-3 outline-none focus:ring-2 focus:ring-navy/30";
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <form noValidate onSubmit={submit} className="rounded-3xl bg-white p-6">
        <h1 className="text-2xl font-bold text-ink">{t("signIn")}</h1>
        <p className="mt-2 text-sm text-ink/60">{t("loginPrompt")}</p>
        <input value={email} onChange={e=>{setEmail(e.target.value); setFieldErrors(c=>({...c,email:""}));}} placeholder={t("emailPlaceholder")} type="email" aria-invalid={Boolean(fieldErrors.email)} className={`mt-5 ${inputClass} ${fieldErrors.email ? inputErrorRing : ""}`} />
        <FieldError message={fieldErrors.email} />
        <input value={secret} onChange={e=>{setSecret(e.target.value); setFieldErrors(c=>({...c,secret:""}));}} placeholder={t("secretPlaceholder")} type="password" aria-invalid={Boolean(fieldErrors.secret)} className={`${inputClass} ${fieldErrors.secret ? inputErrorRing : ""}`} />
        <FieldError message={fieldErrors.secret} />
        {error ? <Toast title={t("toastLoginFailedTitle")} message={t("toastLoginFailedMessage")} tone="error" onClose={() => setError(false)} /> : null}
        {fixToast ? <Toast title={t("toastAdminLoginFixTitle")} message={tv("fixFields")} tone="warning" onClose={() => setFixToast(false)} /> : null}
        <button className="mt-3 w-full cursor-pointer rounded-full bg-navy px-4 py-3 font-semibold text-white">{t("signIn")}</button>
      </form>
    </main>
  );
}
