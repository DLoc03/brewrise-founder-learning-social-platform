"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import type { CurrentUser } from "@/lib/auth";
import {
  confirmCommitment, declineCommitment, fetchConnections, fetchDiscoverProjects, fetchPortfolio,
  proposeCommitment, requestConnection, respondConnection,
  type Commitment, type ConnectionLists, type DiscoverProject, type InvestorConnection, type Portfolio,
} from "@/lib/investments";
import { CheckIcon, HandshakeIcon, RocketIcon, SendIcon } from "./icons";
import { RoleAvatar } from "./role-avatar";
import { Select, btnOutline, btnPrimary } from "./ui";
import { FieldError, Toast, inputErrorRing } from "./feedback";
import { fieldErrorsOf } from "@/lib/api-error";

type ToastSpec = {
  successTitle: string;
  successMessage: string;
  errorTitle: string;
  errorMessage: string;
  fixTitle?: string;
  onFieldErrors?: (fields: Record<string, string>) => boolean;
};
type Act = (action: () => Promise<unknown>, spec: ToastSpec) => void;

const inputClass = "rounded-full bg-white px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-navy/30";

function StatusChip({ status }: { status: string }) {
  const t = useTranslations("investments");
  const tone = status === "confirmed" || status === "accepted"
    ? "bg-teal-brand/10 text-teal-brand"
    : status === "declined" ? "bg-mist text-ink/50" : "bg-amber-brand/20 text-ink";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{t(`status.${status}`)}</span>;
}

function CommitmentRow({ commitment, user, isFounderSide, onAct }: {
  commitment: Commitment; user: CurrentUser; isFounderSide: boolean;
  onAct: Act;
}) {
  const t = useTranslations("investments");
  const open = commitment.status === "proposed" || commitment.status === "partially_confirmed";
  const myConfirmed = isFounderSide ? !!commitment.founder_confirmed_at : !!commitment.investor_confirmed_at;
  return (
    <li className="rounded-2xl bg-white p-4">
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
        {Number(commitment.amount).toLocaleString()} {commitment.currency} · {t(`type.${commitment.type}`)}
        <StatusChip status={commitment.status} />
      </p>
      {commitment.note ? <p className="mt-1 text-sm text-ink/60">{commitment.note}</p> : null}
      <p className="mt-2 text-xs text-ink/55">
        {t("investorSide")}: {commitment.investor_confirmed_at ? t("confirmedMark") : t("waitingMark")} ·{" "}
        {t("founderSide")}: {commitment.founder_confirmed_at ? t("confirmedMark") : t("waitingMark")}
      </p>
      {open ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {!myConfirmed ? (
            <button type="button" onClick={() => onAct(() => confirmCommitment(commitment.id), {
              successTitle: t("toastCommitmentConfirmedTitle"), successMessage: t("toastCommitmentConfirmedMessage"),
              errorTitle: t("toastCommitmentConfirmFailedTitle"), errorMessage: t("toastCommitmentConfirmFailedMessage"),
            })} className={btnPrimary}>
              <CheckIcon className="h-4 w-4" />{t("confirm")}
            </button>
          ) : <span className="text-xs font-medium text-teal-brand">{t("waitingOtherSide")}</span>}
          <button type="button" onClick={() => onAct(() => declineCommitment(commitment.id), {
            successTitle: t("toastCommitmentDeclinedTitle"), successMessage: t("toastCommitmentDeclinedMessage"),
            errorTitle: t("toastCommitmentDeclineFailedTitle"), errorMessage: t("toastCommitmentDeclineFailedMessage"),
          })} className={btnOutline}>
            {t("decline")}
          </button>
        </div>
      ) : null}
      <span className="sr-only">{user.id}</span>
    </li>
  );
}

function ConnectionCard({ connection, user, side, onAct }: {
  connection: InvestorConnection; user: CurrentUser; side: "investor" | "founder";
  onAct: Act;
}) {
  const t = useTranslations("investments");
  const tv = useTranslations("validation");
  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [currency, setCurrency] = useState("USD");
  const [type, setType] = useState("equity");
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  return (
    <article className="rounded-[1.75rem] bg-mist p-5">
      <div className="flex flex-wrap items-center gap-3">
        <RoleAvatar role="investor" size="sm" label={t("investorRole")} />
        <div className="min-w-0 flex-1">
          <h4 className="font-bold text-ink">
            {side === "founder" ? connection.investor?.name : connection.project?.name}
          </h4>
          <p className="text-xs text-ink/55">
            {side === "founder" ? connection.project?.name : connection.project?.organization?.name}
          </p>
        </div>
        <StatusChip status={connection.status} />
      </div>
      {connection.message ? <p className="mt-3 text-sm text-ink/70">{connection.message}</p> : null}
      {side === "founder" && connection.status === "pending" ? (
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => onAct(() => respondConnection(connection.id, "accepted"), {
              successTitle: t("toastConnectionAcceptedTitle"), successMessage: t("toastConnectionAcceptedMessage"),
              errorTitle: t("toastConnectionRespondFailedTitle"), errorMessage: t("toastConnectionRespondFailedMessage"),
            })} className={btnPrimary}>
            <CheckIcon className="h-4 w-4" />{t("accept")}
          </button>
          <button type="button" onClick={() => onAct(() => respondConnection(connection.id, "declined"), {
            successTitle: t("toastConnectionDeclinedTitle"), successMessage: t("toastConnectionDeclinedMessage"),
            errorTitle: t("toastConnectionRespondFailedTitle"), errorMessage: t("toastConnectionRespondFailedMessage"),
          })} className={btnOutline}>
            {t("decline")}
          </button>
        </div>
      ) : null}
      {(connection.commitments ?? []).length > 0 ? (
        <ul className="mt-4 space-y-3">
          {connection.commitments!.map((c) => (
            <CommitmentRow key={c.id} commitment={c} user={user} isFounderSide={side === "founder"} onAct={onAct} />
          ))}
        </ul>
      ) : null}
      {connection.status === "accepted" ? (
        <form noValidate className="mt-4 space-y-1 rounded-2xl bg-white/60 p-4"
          onSubmit={(e) => { e.preventDefault();
            const value = Number(amount);
            if (!amount.trim()) { setAmountError(tv("enterCommitmentAmount")); return; }
            if (!Number.isFinite(value) || value <= 0) { setAmountError(tv("commitmentAmountPositive")); return; }
            if (note.length > 1000) { setNoteError(tv("commitmentNoteTooLong")); return; }
            setAmountError(null);
            setNoteError(null);
            onAct(async () => {
              await proposeCommitment(connection.id, { amount: value, currency, type, note });
              setAmount(""); setNote("");
            }, {
              successTitle: t("toastCommitmentProposedTitle"), successMessage: t("toastCommitmentProposedMessage"),
              errorTitle: t("toastCommitmentProposeFailedTitle"), errorMessage: t("toastCommitmentProposeFailedMessage"),
              fixTitle: t("toastCommitmentFixTitle"),
              onFieldErrors: (fields) => {
                let handled = false;
                if (fields.amount) { setAmountError(amount.trim() ? tv("commitmentAmountPositive") : tv("enterCommitmentAmount")); handled = true; }
                if (fields.note) { setNoteError(tv("commitmentNoteTooLong")); handled = true; }
                return handled;
              },
            }); }}>
          <p className="text-sm font-bold text-navy">{t("proposeTitle")}</p>
          <div className="flex flex-wrap gap-2">
            <input value={amount} onChange={(e) => { setAmount(e.target.value); if (amountError) setAmountError(null); }} inputMode="decimal"
              placeholder={t("amountPlaceholder")} aria-invalid={Boolean(amountError)} className={`${inputClass} w-36 ${amountError ? inputErrorRing : ""}`} />
            <Select value={currency} onChange={setCurrency} ariaLabel={t("currency")}
              options={["USD", "VND", "EUR"].map((c) => ({ value: c, label: c }))} />
            <Select value={type} onChange={setType} ariaLabel={t("typeLabel")}
              options={["equity", "convertible", "grant", "revenue_share"].map((v) => ({ value: v, label: t(`type.${v}`) }))} />
          </div>
          <FieldError message={amountError} />
          <input value={note} onChange={(e) => { setNote(e.target.value); if (noteError) setNoteError(null); }} placeholder={t("notePlaceholder")}
            aria-invalid={Boolean(noteError)} className={`${inputClass} w-full ${noteError ? inputErrorRing : ""}`} />
          <FieldError message={noteError} />
          <button className={btnPrimary}><SendIcon className="h-4 w-4" />{t("propose")}</button>
          <p className="text-xs text-ink/55">{t("noMoneyNote")}</p>
        </form>
      ) : null}
    </article>
  );
}

export function InvestorPipeline({ user, projectId, discoverOnly }: { user: CurrentUser; projectId?: number; discoverOnly?: boolean }) {
  const t = useTranslations("investments");
  const tv = useTranslations("validation");
  const [discover, setDiscover] = useState<DiscoverProject[]>([]);
  const [lists, setLists] = useState<ConnectionLists | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [toast, setToast] = useState<{ title: string; message: string; tone: "success" | "error" | "warning" | "info" } | null>(null);
  const [connectMessage, setConnectMessage] = useState<Record<number, string>>({});
  const isInvestor = user.role_profiles.some(
    (p) => p.role === "investor" && p.verification_status === "verified");

  const refresh = useCallback(async () => {
    const [connections, found, port] = await Promise.all([
      fetchConnections().catch(() => null),
      isInvestor ? fetchDiscoverProjects().catch(() => []) : Promise.resolve([]),
      isInvestor ? fetchPortfolio().catch(() => null) : Promise.resolve(null),
    ]);
    setLists(connections); setDiscover(found); setPortfolio(port);
  }, [isInvestor]);

  useEffect(() => { refresh().catch(() => undefined); }, [refresh]);

  async function act(action: () => Promise<unknown>, spec: ToastSpec) {
    try {
      await action();
      setToast({ title: spec.successTitle, message: spec.successMessage, tone: "success" });
      await refresh();
    } catch (error) {
      const fields = fieldErrorsOf(error);
      if (Object.keys(fields).length > 0 && spec.onFieldErrors?.(fields)) {
        setToast({ title: spec.fixTitle ?? t("toastCommitmentFixTitle"), message: tv("fixFields"), tone: "warning" });
      } else {
        setToast({ title: spec.errorTitle, message: spec.errorMessage, tone: "error" });
      }
    }
  }

  const incoming = discoverOnly ? [] : (lists?.incoming ?? []).filter((c) => !projectId || c.project_id === projectId);
  const mine = discoverOnly ? [] : (lists?.as_investor ?? []).filter((c) => !projectId || c.project_id === projectId);
  if (!isInvestor && incoming.length === 0 && mine.length === 0) return null;

  return (
    <section className="mt-6 rounded-[1.75rem] bg-white p-6">
      <h3 className="flex items-center gap-2 text-xl font-bold text-ink">
        <HandshakeIcon className="h-5 w-5 text-navy" />{t("title")}
      </h3>
      <p className="mt-1 text-sm text-ink/60">{t("subtitle")}</p>
      {toast ? <Toast title={toast.title} message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}

      {isInvestor && !projectId ? (
        <>
          <h4 className="mt-6 flex items-center gap-2 font-bold text-navy">
            <RocketIcon className="h-5 w-5" />{t("discoverTitle")}
          </h4>
          {discover.length === 0 ? <p className="mt-3 text-sm text-ink/50">{t("discoverEmpty")}</p> : (
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {discover.map((p) => (
                <article key={p.id} className="rounded-[1.75rem] bg-mist p-5">
                  <h5 className="font-bold text-ink">{p.name}</h5>
                  <p className="mt-1 text-sm text-ink/70">{p.summary}</p>
                  <p className="mt-2 text-xs text-ink/55">
                    {p.organization?.name} · {t(`stage.${p.stage}`)}
                    {p.funding_ask ? ` · ${p.funding_ask}` : ""}
                  </p>
                  {p.is_own_project ? (
                    <p className="mt-3 text-xs font-medium text-ink/50">{t("ownProject")}</p>
                  ) : p.my_connection && p.my_connection.status !== "declined" ? (
                    <p className="mt-3"><StatusChip status={p.my_connection.status} /></p>
                  ) : (
                    <form className="mt-3 space-y-2" noValidate onSubmit={(e) => { e.preventDefault();
                      if ((connectMessage[p.id] ?? "").length > 1000) {
                        setToast({ title: t("toastConnectMessageFixTitle"), message: tv("connectMessageTooLong"), tone: "warning" });
                        return;
                      }
                      act(() => requestConnection(p.id, connectMessage[p.id] ?? ""), {
                        successTitle: t("toastConnectionRequestedTitle"), successMessage: t("toastConnectionRequestedMessage"),
                        errorTitle: t("toastConnectionRequestFailedTitle"), errorMessage: t("toastConnectionRequestFailedMessage"),
                      }); }}>
                      <input value={connectMessage[p.id] ?? ""}
                        onChange={(e) => setConnectMessage({ ...connectMessage, [p.id]: e.target.value })}
                        placeholder={t("connectMessagePlaceholder")} className={`${inputClass} w-full`} />
                      <button className={btnPrimary}><SendIcon className="h-4 w-4" />{t("connect")}</button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          )}
          <h4 className="mt-8 font-bold text-navy">{t("portfolioTitle")}</h4>
          {!portfolio || portfolio.portfolio.length === 0 ? (
            <p className="mt-3 text-sm text-ink/50">{t("portfolioEmpty")}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {portfolio.portfolio.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-mist px-4 py-3">
                  <span className="flex-1 font-semibold text-ink">{c.project?.name}</span>
                  <span className="text-sm text-ink/70">
                    {Number(c.amount).toLocaleString()} {c.currency} · {t(`type.${c.type}`)}
                  </span>
                  <StatusChip status={c.status} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-ink/55">{t("reputationNote")}</p>
        </>
      ) : null}

      {mine.length > 0 ? (
        <>
          <h4 className="mt-8 font-bold text-navy">{t("myConnections")}</h4>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {mine.map((c) => <ConnectionCard key={c.id} connection={c} user={user} side="investor" onAct={act} />)}
          </div>
        </>
      ) : null}

      {incoming.length > 0 ? (
        <>
          <h4 className="mt-8 font-bold text-navy">{t("incomingTitle")}</h4>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {incoming.map((c) => <ConnectionCard key={c.id} connection={c} user={user} side="founder" onAct={act} />)}
          </div>
        </>
      ) : null}
    </section>
  );
}
