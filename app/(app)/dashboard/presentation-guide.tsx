"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Presentation } from "lucide-react";

const steps = [
  ["داشبورد", "/dashboard", "خالص درآمد، هزینه و سود را روی نمودار توضیح بده."],
  ["دستیار", "/dashboard/assistant", "بدهکاران را بپرس و برای علی فاکتور بساز. بین دو مشتری، محمدی را انتخاب کن."],
  ["فاکتور فروش", "/dashboard/invoices", "پیش‌نویس را باز کن. قبل از صدور، مبلغ و اقلام را بررسی کن."],
  ["گزارش", "/dashboard/reports/profit-loss", "نشان بده که پیش‌نویس تا زمان ثبت نهایی روی سود اثر ندارد."],
] as const;

export function PresentationGuide() {
  const [open,setOpen]=useState(false);
  return <section className="mb-5 overflow-hidden rounded-2xl border border-teal-200 bg-teal-50 text-sm text-teal-950">
    <button type="button" className="flex w-full items-center gap-2 px-4 py-3" aria-expanded={open}
      aria-controls="demo-steps" onClick={()=>setOpen(!open)}>
      <Presentation size={18}/><strong>نسخهٔ نمایشی</strong>
      <span className="text-xs text-teal-800">داده‌ها موقت‌اند و با پایان اجرا پاک می‌شوند.</span>
      <span className="mr-auto font-semibold">راهنمای ارائه</span>
      <ChevronDown size={16} className={open?"rotate-180":""}/>
    </button>
    <ol id="demo-steps" hidden={!open} className="grid grid-cols-4 gap-3 p-3 pt-0">
      {steps.map(([title,href,tip],index)=><li key={href}>
        <Link href={href} onClick={()=>setOpen(false)} className="block h-full rounded-xl bg-white p-3 hover:ring-1 hover:ring-teal-500">
          <strong>{(index+1).toLocaleString("fa-IR")} · {title}</strong>
          <p className="mt-1 text-xs leading-6 text-slate-600">{tip}</p>
        </Link>
      </li>)}
    </ol>
  </section>;
}
