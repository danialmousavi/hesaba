"use client";

import { useState, type FormEvent } from "react";
import { PersianDatePicker } from "@/components/ui/fields";
import { Button } from "@/components/ui/primitives";

export type DashboardRange = { from: string; to: string };

export function DashboardDateFilter({ startDate, endDate, onApply }: { startDate: string; endDate: string; onApply: (range: DashboardRange | null) => void }) {
  const [from, setFrom] = useState(startDate);
  const [to, setTo] = useState(endDate);
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!from || !to) { setError("تاریخ شروع و پایان را انتخاب کنید."); return; }
    const range = { from, to };
    if (range.from > range.to) { setError("تاریخ شروع نباید بعد از تاریخ پایان باشد."); return; }
    if (range.from < startDate || range.to > endDate) { setError("بازه باید در محدوده سال مالی باشد."); return; }
    setError("");
    onApply(range);
  }

  function reset() {
    setFrom(startDate); setTo(endDate); setError(""); onApply(null);
  }

  return <form onSubmit={submit} className="hs-panel" aria-label="فیلتر بازه عملکرد">
    <h2 className="font-modam text-lg font-bold text-slate-900">بازه عملکرد</h2>
    <p className="mt-1 text-sm leading-7 text-slate-600">این بازه روی درآمد، هزینه، سود و زیان، نمودار ماهانه و اسناد اثر دارد. فروش و مانده‌ها همچنان بر اساس کل سال مالی هستند.</p>
    <div className="mt-4 flex flex-wrap items-end gap-4">
      <div className="w-full min-w-0 space-y-2 sm:w-52"><label htmlFor="dashboard-from" className="text-sm font-medium">از تاریخ</label><PersianDatePicker id="dashboard-from" value={from} onChange={setFrom} min={startDate} max={endDate} placeholder="انتخاب تاریخ شروع" /></div>
      <div className="w-full min-w-0 space-y-2 sm:w-52"><label htmlFor="dashboard-to" className="text-sm font-medium">تا تاریخ</label><PersianDatePicker id="dashboard-to" value={to} onChange={setTo} min={startDate} max={endDate} placeholder="انتخاب تاریخ پایان" /></div>
      <Button type="submit">اعمال بازه</Button>
      <Button variant="outline" onClick={reset}>کل سال مالی</Button>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </form>;
}
