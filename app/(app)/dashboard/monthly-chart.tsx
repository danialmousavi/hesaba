"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";

import { useEffect, useState } from "react";
import type { DashboardRange } from "./dashboard-date-filter";

import { chartScale, monthNames, money } from "./chart-scale";
import { EmptyState, Skeleton } from "@/components/ui/primitives";

export type Month = { year: number; month: number; revenue: string; expenses: string };
export function MonthlyChart({ yearId, range }: { yearId: string; range: DashboardRange | null }) {
  const [months, setMonths] = useState<Month[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams({ fiscalYearId: yearId, ...(range ?? {}) });
        const response = await fetch(`/api/dashboard/monthly?${params}`, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "دریافت اطلاعات نمودار انجام نشد.");
        if (!controller.signal.aborted) setMonths(data.months);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "ارتباط با سرور برقرار نشد.");
      }
    }
    void load();
    return () => controller.abort();
  }, [yearId, range, attempt]);

  if (error) return <p role="alert" className="hs-panel text-sm text-red-700">{error} <button className="underline" onClick={() => { setError(""); setAttempt(attempt + 1); }}>تلاش دوباره</button></p>;
  return months ? <PerformanceChart months={months} /> : <Skeleton className="h-80" />;
}

export function PerformanceChart({ months }: { months: Month[] }) {
  const [selected, setSelected] = useState(months.length - 1);
  const current = months[selected];
  const scale = chartScale(months.flatMap(item => [BigInt(item.revenue), BigInt(item.expenses)]));
  const monthLabel = (item: Month) => `${monthNames[item.month - 1]} ${item.year.toLocaleString("fa-IR")}`;
  return <section className="hs-panel min-w-0" aria-labelledby="monthly-chart-title">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h2 id="monthly-chart-title" className="font-modam text-lg font-bold">درآمد و هزینه ماهانه</h2>
      <div className="flex items-center gap-2 text-xs text-slate-600">
        <span className="size-2.5 rounded-full bg-emerald-600" />درآمد
        <span className="ms-2 size-2.5 rounded-full bg-amber-500" />هزینه
      </div>
    </div>
    {!current ? <EmptyState title="گردشی برای این بازه ثبت نشده است" /> : <>
      <div className="overflow-x-auto" dir="ltr">
        <div className="relative flex justify-evenly" style={{ minWidth: months.length * 60 }}>
          {[0, 25, 50, 75].map(top => <div key={top} aria-hidden className="absolute inset-x-0 border-t border-dashed border-slate-200" style={{ top: top * 1.6 }} />)}
          <div aria-hidden className="absolute inset-x-0 border-t border-slate-400" style={{ top: (100 - scale.baseline) * 1.6 }} />
          {months.map((item, index) => <button key={monthLabel(item)} type="button" aria-pressed={selected === index}
            aria-label={`${monthLabel(item)}، درآمد ${money(item.revenue)} و هزینه ${money(item.expenses)} ریال`}
            onClick={() => setSelected(index)}
            className="relative flex-1 cursor-pointer rounded-lg text-xs text-slate-600 hover:bg-slate-50 focus-visible:-outline-offset-2 aria-pressed:bg-emerald-50/60 aria-pressed:font-bold aria-pressed:text-emerald-900">
            <span className="relative mx-auto block h-[160px] max-w-12">
              <span className="absolute left-[8%] w-[38%] rounded-sm bg-emerald-600" style={scale.bar(BigInt(item.revenue))} />
              <span className="absolute right-[8%] w-[38%] rounded-sm bg-amber-500" style={scale.bar(BigInt(item.expenses))} />
            </span>
            <span className="block py-2">{monthNames[item.month - 1]}</span>
          </button>)}
        </div>
      </div>
      <div aria-live="polite" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas p-3 text-xs leading-6 wrap-anywhere">
        <strong>{monthLabel(current)}</strong>
        <span>درآمد <bdi className="font-bold text-emerald-800">{money(current.revenue)}</bdi> ریال</span>
        <span>هزینه <bdi className="font-bold text-amber-800">{money(current.expenses)}</bdi> ریال</span>
      </div>
      <p className="mt-2 text-xs leading-6 text-muted">برای دیدن ارقام، ماه را انتخاب کنید. فقط ماه‌های دارای گردش نمایش داده می‌شوند.{scale.baseline > 0 && " مقادیر منفی زیر خط صفر قرار دارند."}</p>
    </>}
  </section>;
}
