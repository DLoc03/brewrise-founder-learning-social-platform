"use client";

/** ⋯ overflow menu for instructor rows (Bước 2-3): lifecycle, delete, move. */
import { useState } from "react";
import { useDismiss } from "./ui";

export type InstructorMenuItem = {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
};

export function InstructorMenu({
  label,
  items,
  note,
}: {
  label: string;
  items: InstructorMenuItem[];
  note?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  if (items.length === 0 && !note) return null;
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((state) => !state)}
        className="grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-mist text-lg font-bold leading-none text-navy transition hover:bg-navy/10"
      >
        ⋯
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={label}
          className="absolute right-0 top-11 z-50 w-64 rounded-3xl bg-white p-1.5 shadow-xl shadow-navy/10"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
              className={`w-full cursor-pointer rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                item.danger ? "text-red-700 hover:bg-red-50" : "text-ink hover:bg-mist"
              }`}
            >
              {item.label}
            </button>
          ))}
          {note ? <p className="px-3 py-2.5 text-sm leading-5 text-ink/55">{note}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
