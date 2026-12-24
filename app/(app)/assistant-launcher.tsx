"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export function AssistantLauncher() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  // The parties page provides an inline shortcut so row actions stay unobstructed.
  if (path === "/dashboard/parties") return null;

  return <>
    <button type="button" onClick={() => setOpen(true)} aria-label="باز کردن دستیار هوشمند" className="fixed bottom-5 left-5 z-40 flex h-14 items-center gap-2 rounded-full bg-emerald-700 px-4 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 transition hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-200 print:hidden sm:bottom-7 sm:left-7">
      <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-lg">✦</span>
      <span className="hidden sm:inline">دستیار</span>
    </button>
    {open && <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="assistant-launcher-title" aria-describedby="assistant-launcher-description">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-4"><div><p className="text-sm font-semibold text-emerald-700">دستیار محلی حسابا</p><h2 id="assistant-launcher-title" className="mt-2 font-modam text-2xl font-bold text-slate-900">چطور کمکتان کنم؟</h2></div><button type="button" onClick={() => setOpen(false)} aria-label="بستن پنجره دستیار" className="rounded-lg px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800">×</button></div>
        <p id="assistant-launcher-description" className="mt-4 text-sm leading-7 text-slate-600">می‌توانید برای ساخت پیش‌نویس درآمد، هزینه یا فاکتور از دستیار استفاده کنید. پیشنهادها فقط پس از پیش‌نمایش و تأیید شما ثبت می‌شوند.</p>
        <div className="mt-5 grid gap-3"><Link href="/dashboard/assistant" onClick={() => setOpen(false)} className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-right text-sm font-semibold text-emerald-900 hover:bg-emerald-100">ساخت یک پیش‌نویس مالی <span className="mr-1 text-emerald-700">←</span></Link><Link href="/dashboard/reports/profit-loss" onClick={() => setOpen(false)} className="rounded-xl border border-slate-200 p-4 text-right text-sm font-semibold text-slate-800 hover:bg-slate-50">مشاهده گزارش سود و زیان <span className="mr-1 text-slate-500">←</span></Link></div>
        <p className="mt-5 text-xs leading-6 text-slate-500">Ollama روی همین سیستم اجرا می‌شود و اطلاعات مالی به سرویس خارجی ارسال نمی‌شود.</p>
      </div>
    </div>}
  </>;
}
