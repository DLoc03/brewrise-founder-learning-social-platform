"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Shared skeleton primitives and per-route loading shells.
 *
 * Convention (YouTube/Facebook/Coursera standard): every route reserves
 * the final geometry while loading — same container, heading block, card
 * grid, filter row — so content landing causes no layout shift. The
 * skeleton only becomes visible after ~200ms; faster responses swap
 * straight to content with no visible flash. During the delay the shell
 * still occupies its reserved space (invisible), so height never
 * collapses. Header/avatar slot is outside these shells and stays put.
 */

export function SkelBar({ className = "" }: { className?: string }) {
  return <span className={`block rounded-full bg-navy/10 ${className}`} aria-hidden />;
}

export function SkelAvatar({ className = "h-11 w-11" }: { className?: string }) {
  return <span className={`block shrink-0 rounded-full bg-navy/10 ${className}`} aria-hidden />;
}

export function SkelPill({ className = "h-9 w-24" }: { className?: string }) {
  return <span className={`block shrink-0 rounded-full bg-navy/10 ${className}`} aria-hidden />;
}

export function SkelCard({ className = "" }: { className?: string }) {
  return (
    <div className={`min-h-44 rounded-[1.75rem] bg-white p-5 ${className}`} aria-hidden>
      <div className="flex items-center gap-3">
        <SkelAvatar />
        <div className="min-w-0 flex-1">
          <SkelBar className="h-4 w-3/4" />
          <SkelBar className="mt-2 h-3 w-1/2" />
        </div>
      </div>
      <SkelBar className="mt-5 h-3.5 w-full" />
      <SkelBar className="mt-2.5 h-3.5 w-4/5" />
      <div className="mt-5 flex gap-2">
        <SkelPill className="h-7 w-20" />
        <SkelPill className="h-7 w-24" />
      </div>
    </div>
  );
}

export function SkelCardGrid({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: count }, (_, index) => (
        <SkelCard key={index} />
      ))}
    </div>
  );
}

export function SkelHeading() {
  return (
    <div aria-hidden>
      <div className="flex items-center gap-3">
        <span className="block h-11 w-11 shrink-0 rounded-2xl bg-navy/10" />
        <SkelBar className="h-8 w-56 max-w-[60vw]" />
      </div>
      <SkelBar className="mt-3 h-3.5 w-80 max-w-full" />
    </div>
  );
}

export function SkelFilterRow() {
  return (
    <div className="mt-6 flex min-h-11 flex-wrap items-center gap-2" aria-hidden>
      <span className="block h-11 min-w-0 flex-1 basis-56 rounded-full bg-white" />
      <SkelPill className="h-11 w-32" />
      <SkelPill className="h-11 w-32" />
      <SkelPill className="h-11 w-28" />
    </div>
  );
}

/**
 * Delays skeleton visibility ~200ms to avoid flash on fast responses.
 * Geometry is reserved from first paint (opacity 0), then fades in.
 */
export function DelayedSkeleton({ children, delayMs = 200 }: { children: ReactNode; delayMs?: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);
  return (
    <div className={`animate-pulse transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`} aria-busy="true">
      {children}
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <DelayedSkeleton>{children}</DelayedSkeleton>
    </main>
  );
}

/** /learning hub: heading, continue card, section + card grid, band. */
export function LearningHubSkeleton() {
  return (
    <Shell>
      <SkelHeading />
      <div className="mt-6 min-h-36 rounded-[1.75rem] bg-white p-6" aria-hidden>
        <SkelBar className="h-3 w-28" />
        <SkelBar className="mt-4 h-7 w-64 max-w-full" />
        <SkelBar className="mt-3 h-2.5 w-full" />
        <SkelBar className="mt-2.5 h-3 w-48 max-w-full" />
      </div>
      <div className="mt-10" aria-hidden>
        <SkelBar className="h-6 w-52" />
        <div className="mt-4"><SkelCardGrid count={3} /></div>
      </div>
      <div className="mt-10" aria-hidden>
        <SkelBar className="h-6 w-44" />
        <div className="mt-4"><SkelCardGrid count={3} /></div>
      </div>
    </Shell>
  );
}

/** /learning/my and /learning/explore: heading, filter row, card grid. */
export function LearningListSkeleton() {
  return (
    <Shell>
      <SkelHeading />
      <SkelFilterRow />
      <div className="mt-6"><SkelCardGrid count={6} /></div>
    </Shell>
  );
}

/** /learning/[enrollmentId]: status bar, two-column outline + lesson. */
export function CourseWorkspaceSkeleton() {
  return (
    <Shell>
      <SkelBar className="h-4 w-32" />
      <div className="mt-4 min-h-28 rounded-[1.75rem] bg-white p-6" aria-hidden>
        <SkelBar className="h-7 w-72 max-w-full" />
        <SkelBar className="mt-4 h-2.5 w-full" />
        <SkelBar className="mt-2.5 h-3 w-56 max-w-full" />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-[20rem_1fr]" aria-hidden>
        <div className="min-h-96 rounded-[1.75rem] bg-white p-5">
          <SkelBar className="h-5 w-36" />
          {Array.from({ length: 6 }, (_, index) => (
            <SkelBar key={index} className="mt-4 h-4 w-full" />
          ))}
        </div>
        <div className="min-h-96 rounded-[1.75rem] bg-white p-6">
          <SkelBar className="h-6 w-64 max-w-full" />
          <SkelBar className="mt-5 h-3.5 w-full" />
          <SkelBar className="mt-2.5 h-3.5 w-11/12" />
          <SkelBar className="mt-2.5 h-3.5 w-4/5" />
          <SkelBar className="mt-2.5 h-3.5 w-3/5" />
        </div>
      </div>
    </Shell>
  );
}

/** /learning/path/[id]: hero, stat strip, curriculum rows. */
export function PathDetailSkeleton() {
  return (
    <Shell>
      <SkelBar className="h-4 w-40" />
      <div className="mt-4 min-h-52 rounded-[1.75rem] bg-white p-6" aria-hidden>
        <SkelBar className="h-9 w-96 max-w-full" />
        <SkelBar className="mt-3 h-9 w-64 max-w-full" />
        <SkelBar className="mt-4 h-3.5 w-80 max-w-full" />
        <div className="mt-6 flex gap-2">
          <SkelPill className="h-11 w-36" />
          <SkelPill className="h-11 w-28" />
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-4" aria-hidden>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="min-h-24 rounded-[1.75rem] bg-white p-5">
            <SkelBar className="h-3 w-20" />
            <SkelBar className="mt-3 h-6 w-14" />
          </div>
        ))}
      </div>
      <div className="mt-6 min-h-72 rounded-[1.75rem] bg-white p-6" aria-hidden>
        <SkelBar className="h-6 w-56" />
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="mt-5 flex items-center gap-4">
            <SkelAvatar className="h-12 w-12 rounded-2xl" />
            <div className="min-w-0 flex-1">
              <SkelBar className="h-4 w-2/3" />
              <SkelBar className="mt-2 h-3 w-1/3" />
            </div>
            <SkelPill className="h-8 w-20" />
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** /projects: heading, relationship lists, evidence detail panel. */
export function ProjectsSkeleton() {
  return (
    <Shell>
      <SkelHeading />
      <div className="mt-6 flex min-h-10 flex-wrap gap-2" aria-hidden>
        <SkelPill className="h-10 w-32" />
        <SkelPill className="h-10 w-36" />
        <SkelPill className="h-10 w-28" />
      </div>
      <div className="mt-6"><SkelCardGrid count={3} /></div>
      <div className="mt-6 min-h-80 rounded-[1.75rem] bg-white p-6" aria-hidden>
        <SkelBar className="h-7 w-72 max-w-full" />
        <SkelBar className="mt-4 h-3.5 w-full" />
        <SkelBar className="mt-2.5 h-3.5 w-4/5" />
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="min-h-20 rounded-3xl bg-mist p-4">
              <SkelBar className="h-3 w-24" />
              <SkelBar className="mt-2.5 h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}
