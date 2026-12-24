"use client";
import { useEffect } from "react";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    const key = "brewrise-admin-auto-retry";
    if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, "1"); const id = setTimeout(reset, 600); return () => clearTimeout(id); }
  }, [reset]);
  return <main className="mx-auto max-w-xl px-4 py-16"><div className="rounded-3xl bg-white p-6"><h1 className="text-xl font-bold">Đã xảy ra lỗi</h1><button onClick={reset} className="mt-4 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">Thử lại</button></div></main>;
}
