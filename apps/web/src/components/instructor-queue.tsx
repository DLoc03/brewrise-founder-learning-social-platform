"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type { CurrentUser } from "@/lib/auth";
import { switchContext } from "@/lib/auth";
import { fetchInstructorQueue, reviewSubmission, type Submission } from "@/lib/learning";
import { BuildingIcon, CheckIcon } from "./icons";

/** Instructor review queue, loaded per organization after switching role. */
export function InstructorQueue({ user }: { user: CurrentUser }) {
  const t = useTranslations("learning");
  const [queue, setQueue] = useState<Submission[] | null>(null);
  const [feedback, setFeedback] = useState<Record<number, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const memberships = user.organization_memberships.filter((item) => item.membership_role === "instructor");

  if (memberships.length === 0) return null;

  async function openQueue(organizationId: number) {
    try {
      await switchContext({ type: "organization", organization_id: organizationId, membership_role: "instructor" });
      setQueue(await fetchInstructorQueue());
    } catch {
      setMessage(t("error"));
    }
  }

  async function review(submission: Submission, decision: string) {
    try {
      await reviewSubmission(submission.id, decision, feedback[submission.id] ?? "");
      setQueue((current) => current?.filter((item) => item.id !== submission.id) ?? null);
      setMessage(t("reviewed"));
    } catch {
      setMessage(t("error"));
    }
  }

  return (
    <section className="rounded-[1.75rem] bg-white p-6">
      <h2 className="text-xl font-bold text-navy">{t("instructorQueue")}</h2>
      {message ? <p className="mt-3 text-sm font-medium text-teal-brand">{message}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {memberships.map((membership) => (
          <button
            key={membership.id}
            type="button"
            onClick={() => openQueue(membership.organization_id)}
            className="inline-flex items-center gap-1.5 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy"
          >
            <BuildingIcon className="h-4 w-4" />
            {membership.organization.name}
          </button>
        ))}
      </div>
      {queue !== null ? (
        queue.length === 0 ? (
          <p className="mt-4 text-sm text-ink/60">{t("queueEmpty")}</p>
        ) : (
          <div className="mt-4 space-y-4">
            {queue.map((submission) => (
              <article key={submission.id} className="rounded-3xl bg-mist p-5">
                <h3 className="font-bold text-ink">
                  {submission.assignment?.title} · v{submission.version}
                </h3>
                <p className="text-xs text-ink/60">
                  {submission.user?.name} · {submission.user?.email}
                </p>
                <p className="mt-2 text-sm leading-6 text-ink/80">{submission.content}</p>
                <textarea
                  value={feedback[submission.id] ?? ""}
                  onChange={(event) => setFeedback((current) => ({ ...current, [submission.id]: event.target.value }))}
                  placeholder={t("feedbackPlaceholder")}
                  rows={2}
                  className="mt-3 w-full rounded-2xl bg-white p-3 text-sm text-ink outline-none ring-navy/20 placeholder:text-ink/45 focus:ring-2"
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => review(submission, "approved")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-teal-brand px-4 py-2 text-sm font-semibold text-white"
                  >
                    <CheckIcon className="h-4 w-4" />
                    {t("approve")}
                  </button>
                  <button
                    type="button"
                    onClick={() => review(submission, "revision_requested")}
                    className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy"
                  >
                    {t("requestRevision")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : null}
    </section>
  );
}
