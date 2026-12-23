"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Link, useRouter } from "@/i18n/navigation";
import { login, register } from "@/lib/auth";
import { EyeIcon, EyeOffIcon, UserIcon } from "./icons";

const schema = z.object({
  name: z.string().min(2).optional(),
  email: z.string().email(),
  secret: z.string().min(8),
  confirmation: z.string().optional(),
});

type Values = z.infer<typeof schema>;

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const {
    register: field,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setFailed(false);
    try {
      if (mode === "login") {
        await login(values.email, values.secret);
      } else {
        if (!values.name || values.secret !== values.confirmation) throw new Error("mismatch");
        await register(values.name, values.email, values.secret, locale);
      }
      router.push("/");
      router.refresh();
    } catch {
      setFailed(true);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-2xl bg-mist px-4 py-3 text-sm text-ink outline-none ring-navy/30 focus:ring-2";

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <section className="rounded-[2rem] bg-white p-8">
        <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-navy font-heading text-xl font-bold text-white">
          Br
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-amber-brand" />
        </span>
        <h1 className="mt-5 text-2xl font-bold text-ink">{mode === "login" ? t("loginTitle") : t("registerTitle")}</h1>
        <p className="mt-2 text-sm leading-6 text-ink/70">
          {mode === "login" ? t("loginSubtitle") : t("registerSubtitle")}
        </p>
        <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)}>
          {mode === "register" && (
            <label className="block text-sm font-medium text-ink">
              {t("name")}
              <input className={inputClass} autoComplete="name" placeholder={t("namePlaceholder")} {...field("name")} />
            </label>
          )}
          <label className="block text-sm font-medium text-ink">
            {t("email")}
            <input className={inputClass} type="email" autoComplete="email" placeholder={t("emailPlaceholder")} {...field("email")} />
          </label>
          <label className="block text-sm font-medium text-ink">
            {t("password")}
            <PasswordField
              inputClass={inputClass}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder={t("passwordPlaceholder")}
              showLabel={t("showPassword")}
              hideLabel={t("hidePassword")}
              fieldProps={field("secret")}
            />
          </label>
          {mode === "register" && (
            <label className="block text-sm font-medium text-ink">
              {t("passwordConfirmation")}
              <PasswordField
                inputClass={inputClass}
                autoComplete="new-password"
                placeholder={t("passwordConfirmationPlaceholder")}
                showLabel={t("showPassword")}
                hideLabel={t("hidePassword")}
                fieldProps={field("confirmation")}
              />
            </label>
          )}
          {failed && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{t("error")}</p>}
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-navy px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            <UserIcon className="h-4 w-4" />
            {mode === "login" ? t("login") : t("register")}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-ink/70">
          {mode === "login" ? t("noAccount") : t("hasAccount")}{" "}
          <Link href={mode === "login" ? "/register" : "/login"} className="font-semibold text-navy">
            {mode === "login" ? t("register") : t("login")}
          </Link>
        </p>
      </section>
    </main>
  );
}


function PasswordField({
  inputClass,
  autoComplete,
  placeholder,
  showLabel,
  hideLabel,
  fieldProps,
}: {
  inputClass: string;
  autoComplete: string;
  placeholder: string;
  showLabel: string;
  hideLabel: string;
  fieldProps: React.InputHTMLAttributes<HTMLInputElement>;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <input
        className={`${inputClass} pr-12`}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        {...fieldProps}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? hideLabel : showLabel}
        aria-pressed={visible}
        className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-ink/55 hover:bg-white hover:text-navy"
      >
        {visible ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
      </button>
    </span>
  );
}
