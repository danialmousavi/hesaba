"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Modal } from "@/components/ui/overlays";
import { StatCard, Skeleton } from "@/components/ui/primitives";
import { ReceiptText } from "lucide-react";
import { monthNames as names, money } from "./chart-scale";

export type Sales = { fiscalYear: { name: string; endDate: string }; totals: { count: string; amount: string }; months: { year: number; month: number; count: string; amount: string }[] };
const formatDate = (value: string) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));

export function SalesOverview({ yearId }: { yearId: string }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: Sales; error?: string } | null>(null);
  const key = `${yearId}:${attempt}`;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/dashboard/sales?fiscalYearId=${encodeURIComponent(yearId)}`, { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "دریافت آمار فروش انجام نشد.");
        if (!controller.signal.aborted) setResult({ key, data: body });
      } catch (error) { if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : "ارتباط با سرور برقرار نشد." }); }
    }
    void load(); return () => controller.abort();
  }, [yearId, key]);
  const current = result?.key === key ? result : null;
  if (current?.error) return <div role="alert" className="hs-panel text-sm text-red-700">{current.error} <button type="button" className="underline" onClick={() => setAttempt(attempt + 1)}>تلاش دوباره</button></div>;
  return current?.data ? <SalesCard sales={current.data} /> : <Skeleton className="h-40" />;
}

export function SalesCard({ sales }: { sales: Sales }) {
  const max = sales.months.reduce((largest, month) => BigInt(month.amount) > largest ? BigInt(month.amount) : largest, 0n);
  return <StatCard title="فروش کل سال مالی" tone="ai" icon={<ReceiptText size={20} />}
    value={<>{money(sales.totals.amount)} <small className="text-xs font-normal">ریال</small></>}
    detail={<div className="flex flex-wrap justify-between gap-2">
      <span>{money(sales.totals.count)} فاکتور</span>
      <Modal title="فروش ماهانه" description={`فاکتورهای معتبر تا ${formatDate(sales.fiscalYear.endDate)}، پس از تخفیف و با مالیات، مستقل از دریافت وجه.`}
        trigger={<button type="button" className="cursor-pointer font-semibold text-emerald-800 underline underline-offset-4">جزئیات فروش</button>}>
        {!sales.months.length && <p className="text-sm">فاکتور معتبری در این سال وجود ندارد.</p>}
        <ul className="space-y-4">{sales.months.map(month => <li key={month.year + "-" + month.month}>
          <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
            <span>{names[month.month - 1]} {month.year.toLocaleString("fa-IR")} · {money(month.count)} فاکتور</span>
            <strong>{money(month.amount)} ریال</strong>
          </div>
          <div className="h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600"
            style={{ width: (max ? Number(BigInt(month.amount) * 10000n / max) / 100 : 0) + "%" }} /></div>
        </li>)}</ul>
        <Link href="/dashboard/reports/sales" className="mt-5 inline-block text-sm font-bold text-emerald-800">گزارش فروش و مطالبات ←</Link>
      </Modal>
    </div>} />;
}
