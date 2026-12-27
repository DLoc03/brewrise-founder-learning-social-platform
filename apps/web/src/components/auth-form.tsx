"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Link, useRouter } from "@/i18n/navigation";
import { login, register } from "@/lib/auth";
import { EyeIcon, EyeOffIcon, UserIcon } from "./icons";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { fieldErrorsOf } from "@/lib/api-error";


export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const t = useTranslations("auth");
  const tv = useTranslations("validation");
  const schema = z.object({
    name: z.string().superRefine((value, ctx) => {
      if (value && value.trim().length < 2) ctx.addIssue({ code: "custom", message: tv("nameMinLength") });
      if (value.length > 120) ctx.addIssue({ code: "custom", message: tv("nameTooLong") });
    }).optional().or(z.literal("")),
    email: z.string().superRefine((value, ctx) => {
      if (!value.trim()) ctx.addIssue({ code: "custom", message: tv("enterEmail") });
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) ctx.addIssue({ code: "custom", message: tv("enterValidEmail") });
      else if (value.length > 190) ctx.addIssue({ code: "custom", message: tv("emailTooLong") });
    }),
    secret: z.string().superRefine((value, ctx) => {
      if (!value) ctx.addIssue({ code: "custom", message: tv("enterPassword") });
      else if (value.length < 8) ctx.addIssue({ code: "custom", message: tv("passwordMin") });
    }),
    confirmation: z.string().optional(),
  });
  type Values = z.infer<typeof schema>;
  const locale = useLocale();
  const router = useRouter();
  const [toast, setToast] = useState<{ title: string; message: string; tone: "error" | "warning" } | null>(null);
  const {
    register: field,
    handleSubmit,
    setError,
    formState: { isSubmitting, errors },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setToast(null);
    try {
      if (mode === "login") {
        await login(values.email, values.secret);
      } else {
        if (!values.name?.trim()) { setError("name", { message: tv("enterName") }); return; }
        if (!values.confirmation) { setError("confirmation", { message: tv("enterPasswordConfirmation") }); return; }
        if (values.secret !== values.confirmation) { setError("confirmation", { message: tv("passwordMismatch") }); return; }
        await register(values.name, values.email, values.secret, locale);
      }
      router.push("/");
      router.refresh();
    } catch (error) {
      const fields = fieldErrorsOf(error);
      const map: Record<string, "name" | "email" | "secret" | "confirmation"> = {
        name: "name", email: "email", password: "secret", password_confirmation: "confirmation",
      };
      // Map API 422s to field-specific localized copy; never surface the
      // raw server string or a generic "invalid" message at a field.
      const specific = (field: string, message: string): string => {
        const lower = message.toLowerCase();
        if (field === "email" && (lower.includes("taken") || lower.includes("already"))) return tv("emailTaken");
        if (field === "email" && lower.includes("credentials")) return tv("credentialsMismatch");
        if (field === "email") return lower.includes("greater") || lower.includes("max") ? tv("emailTooLong") : tv("enterValidEmail");
        if (field === "name") return lower.includes("greater") || lower.includes("max") ? tv("nameTooLong") : tv("enterName");
        if (field === "password_confirmation") return tv("passwordMismatch");
        if (field === "password") return lower.includes("confirmation") ? tv("passwordMismatch") : tv("passwordMin");
        return tv("enterEmail");
      };
      let mapped = false;
      for (const [field, message] of Object.entries(fields)) {
        const target = map[field];
        if (target) { setError(target, { message: specific(field, message) }); mapped = true; }
      }
      if (!mapped) {
        setToast(mode === "login"
          ? { title: t("toastLoginFailedTitle"), message: t("toastLoginFailedMessage"), tone: "error" }
          : { title: t("toastRegisterFailedTitle"), message: t("toastRegisterFailedMessage"), tone: "error" });
      }
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-2xl bg-white px-4 py-3 text-sm text-ink outline-none ring-navy/30 focus:ring-2";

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
        <form className="mt-6 space-y-1" noValidate onSubmit={handleSubmit(onSubmit, () => setToast({
            title: mode === "login" ? t("toastAuthFixFieldsTitle") : t("toastRegisterFixFieldsTitle"),
            message: tv("fixFields"),
            tone: "warning",
          }))}>
          {mode === "register" && (
            <label className="block text-sm font-medium text-ink">
              {t("name")}
              <input className={`${inputClass} ${errors.name ? inputErrorRing : ""}`} autoComplete="name" placeholder={t("namePlaceholder")} aria-invalid={Boolean(errors.name)} {...field("name")} />
              <FieldError message={errors.name?.message} />
            </label>
          )}
          <label className="block text-sm font-medium text-ink">
            {t("email")}
            <input className={`${inputClass} ${errors.email ? inputErrorRing : ""}`} type="email" autoComplete="email" placeholder={t("emailPlaceholder")} aria-invalid={Boolean(errors.email)} {...field("email")} />
            <FieldError message={errors.email?.message} />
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
            <FieldError message={errors.secret?.message} />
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
              <FieldError message={errors.confirmation?.message} />
            </label>
          )}
          {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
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
