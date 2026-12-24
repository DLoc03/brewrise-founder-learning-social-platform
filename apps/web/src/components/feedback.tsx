"use client";

import { useEffect } from "react";

/**
 * Overlay toast: success/error feedback floats above content and never
 * pushes layout. Auto-dismisses; role=status/alert for assistive tech.
 */
export function Toast({ message, tone = "success", onClose }: {
  message: string | null;
  tone?: "success" | "error";
  onClose: () => void;
}) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, 4500);
    return () => clearTimeout(timer);
  }, [message, onClose]);
  if (!message) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-xl sm:inset-x-auto sm:right-6 md:bottom-6 ${
        tone === "error" ? "bg-red-700 shadow-red-900/25" : "bg-navy shadow-navy/25"
      }`}
    >
      {message}
    </p>
  );
}

/**
 * Field error with reserved height: the slot always occupies one line, so
 * showing/clearing an error never shifts surrounding elements.
 */
export function FieldError({ id, message }: { id?: string; message?: string | null }) {
  return (
    <p id={id} role={message ? "alert" : undefined} className="min-h-5 pt-1 text-xs font-medium leading-5 text-red-700">
      {message ?? ""}
    </p>
  );
}

export const inputErrorRing = "ring-2 ring-red-500/70";
