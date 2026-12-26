"use client";

/**
 * Minimal shadcn/ui-style primitives on the existing Tailwind setup:
 * controlled dropdown behaviour (outside click + Escape close), a
 * listbox Select with padded chevron, and shared button/link-button
 * classes. No raw HTML select/menu look anywhere in the interface.
 */

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link } from "@/i18n/navigation";
import { ArrowRightIcon, CheckIcon, ChevronDownIcon } from "./icons";

/** Close an open menu on outside pointer down or Escape. */
export function useDismiss(open: boolean, close: () => void): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

export const btnPrimary =
  "inline-flex cursor-pointer items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy/90 disabled:cursor-not-allowed disabled:opacity-60";
export const btnOutline =
  "inline-flex cursor-pointer items-center gap-2 rounded-full bg-mist px-4 py-2 text-sm font-semibold text-navy transition hover:bg-navy/10 disabled:cursor-not-allowed disabled:opacity-60";
/** Text action that reads as a link: underline on hover, never a filled pill. */
export const linkButton =
  "inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-navy underline-offset-4 hover:underline";

export function ExploreLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={linkButton}>
      {label}
      <ArrowRightIcon className="h-4 w-4" />
    </Link>
  );
}

export type SelectOption = { value: string; label: string; count?: number };

/** shadcn-style select: pill trigger, padded chevron, popover listbox. */
export function Select({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const current = options.find((option) => option.value === value) ?? options[0];
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((state) => !state)}
        className="flex cursor-pointer items-center gap-2 rounded-full border border-navy/20 bg-white py-2.5 pl-4 pr-3 text-sm font-semibold text-navy shadow-sm shadow-navy/5 transition hover:bg-mist"
      >
        <span className="max-w-44 truncate">{current?.label}</span>
        <ChevronDownIcon className={`h-4 w-4 shrink-0 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="scroll-area absolute left-0 top-12 z-50 max-h-72 w-60 overflow-y-auto rounded-3xl bg-white p-1.5 shadow-xl shadow-navy/10"
        >
          {options.map((option) => {
            const active = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`flex w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm hover:bg-mist ${
                  active ? "font-semibold text-navy" : "text-ink/80"
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {typeof option.count === "number" ? (
                  <span className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-semibold text-ink/55">{option.count}</span>
                ) : null}
                {active ? <CheckIcon className="h-4 w-4 shrink-0 text-teal-brand" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** Confirmation dialog for quick enrollment and similar commit actions. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 p-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md rounded-[1.75rem] bg-white p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        <div className="mt-3 text-sm leading-6 text-ink/70">{children}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onCancel} className={btnOutline}>
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} className={btnPrimary}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
