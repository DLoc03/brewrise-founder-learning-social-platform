"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { login } from "@/lib/auth";
export default function LoginPage() {
  const t = useTranslations("admin");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(false);
    try { await login(email, secret); router.push("/"); router.refresh(); } catch { setError(true); }
  }
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <form onSubmit={submit} className="rounded-3xl bg-white p-6">
        <h1 className="text-2xl font-bold text-ink">{t("signIn")}</h1>
        <p className="mt-2 text-sm text-ink/60">{t("loginPrompt")}</p>
        <input value={email} onChange={e=>setEmail(e.target.value)} placeholder={t("emailPlaceholder")} type="email" required className="mt-5 w-full rounded-2xl bg-mist px-4 py-3 outline-none focus:ring-2 focus:ring-navy/30" />
        <input value={secret} onChange={e=>setSecret(e.target.value)} placeholder={t("secretPlaceholder")} type="password" required className="mt-3 w-full rounded-2xl bg-mist px-4 py-3 outline-none focus:ring-2 focus:ring-navy/30" />
        {error ? <p className="mt-3 text-sm text-red-600">{t("error")}</p> : null}
        <button className="mt-5 w-full rounded-full bg-navy px-4 py-3 font-semibold text-white">{t("signIn")}</button>
      </form>
    </main>
  );
}
