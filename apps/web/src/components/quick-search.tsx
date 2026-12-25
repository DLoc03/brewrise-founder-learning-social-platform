"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { ArrowRightIcon, SearchIcon } from "./icons";
import { useDismiss } from "./ui";

export type QuickSearchItem = {
  label: string;
  desc?: string;
  href?: string;
  icon?: ReactNode;
  onSelect?: () => void;
};

/** Diacritic-insensitive matching so "bai tap" finds "Bài tập". */
function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/**
 * Header quick search: type to filter the menus/pages of the current
 * space, click (or Enter for the first match) to jump straight there.
 * White input with a visible border on any header surface — never
 * sinking into the background.
 */
export function QuickSearch({ items, className = "" }: { items: QuickSearchItem[]; className?: string }) {
  const t = useTranslations("nav");
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));

  const visible = useMemo(() => {
    const needle = normalize(query.trim());
    if (!needle) return items;
    return items.filter((item) => normalize(`${item.label} ${item.desc ?? ""}`).includes(needle));
  }, [items, query]);

  function choose(item: QuickSearchItem) {
    setOpen(false);
    setQuery("");
    item.onSelect?.();
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
      <label className="flex min-h-11 items-center gap-2 rounded-full border border-navy/20 bg-white px-3.5 py-2 text-ink/50 shadow-sm focus-within:border-navy/50 focus-within:ring-2 focus-within:ring-navy/15">
        <SearchIcon className="h-4 w-4 shrink-0" />
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && visible[0]) {
              event.preventDefault();
              const first = visible[0];
              if (first.onSelect) choose(first);
              else if (first.href) {
                setOpen(false);
                setQuery("");
                router.push(first.href);
              }
            }
            if (event.key === "Escape") setOpen(false);
          }}
          placeholder={t("quickSearchPlaceholder")}
          aria-label={t("quickSearchLabel")}
          className="w-full min-w-0 border-0 bg-transparent text-sm text-ink outline-none placeholder:text-ink/45"
        />
      </label>
      {open ? (
        <div className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-40 max-h-[70dvh] overflow-y-auto rounded-3xl bg-white p-2 shadow-[0_24px_60px_-24px_rgb(11_34_57/0.35)] ring-1 ring-navy/10 sm:inset-x-auto sm:right-0 sm:w-80">
          {visible.length === 0 ? (
            <p className="px-3 py-3 text-sm text-ink/60">{t("quickSearchEmpty")}</p>
          ) : (
            visible.map((item) => {
              const body = (
                <>
                  {item.icon ? (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mist text-navy">{item.icon}</span>
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{item.label}</span>
                    {item.desc ? <span className="mt-0.5 block truncate text-xs text-ink/55">{item.desc}</span> : null}
                  </span>
                  <ArrowRightIcon className="h-4 w-4 shrink-0 text-ink/35" />
                </>
              );
              const cls = "flex w-full cursor-pointer items-center gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-mist";
              return item.href && !item.onSelect ? (
                <Link key={`${item.label}-${item.href}`} href={item.href} onClick={() => choose(item)} className={cls}>
                  {body}
                </Link>
              ) : (
                <button key={item.label} type="button" onClick={() => choose(item)} className={cls}>
                  {body}
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
