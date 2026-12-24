"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";

import { ArrowDownLeft, ArrowUpRight, ChartNoAxesCombined, CalendarRange } from "lucide-react";
import { Select, StatCard, Skeleton, Button, Badge, DataTable } from "@/components/ui/primitives";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AssistantPanel } from "./assistant-panel";
import { dateFormat, money } from "./chart-scale";
import { MonthlyChart, PerformanceChart, type Month } from "./monthly-chart";
import { SalesOverview, SalesCard, type Sales } from "./sales-overview";
import { BalanceOverview, BalanceDetails, type Balances } from "./balance-overview";
import { DashboardDateFilter, type DashboardRange } from "./dashboard-date-filter";

type Year = { id: string; name: string; status: "OPEN" | "CLOSED"; startDate: string; endDate: string };
type Summary = {
  fiscalYear: { name: string }; revenue: string; expenses: string; profit: string;
  postedCount: number; draftCount: number;
  recentTransactions: { id: string; type: "INCOME" | "EXPENSE"; amount: string; date: string; description: string | null }[];
  recentPosted: { id: string; number: number; date: string; description: string | null }[];
};
export function DashboardSummary({ years, cashAccounts, organization, user, preview }: {
  organization: string; user: string;
  preview?: { summary: Summary; months: Month[]; sales: Sales; balances: Balances };
  years: Year[];
  cashAccounts: { id: string; code: string; name: string; isActive: boolean }[];
}) {
  const [year, setYear] = useState(years.find((item) => item.status === "OPEN")?.id ?? years[0].id);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [range, setRange] = useState<DashboardRange | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams({ fiscalYearId: year, ...(range ?? {}) });
        const response = await fetch(`/api/dashboard/summary?${params}`, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "دریافت خلاصه مالی انجام نشد.");
        if (!controller.signal.aborted) setSummary(data);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "ارتباط با سرور برقرار نشد.");
      }
    }
    void load();
    return () => controller.abort();
  }, [year, range, attempt, preview]);
  const activeYear = years.find((item) => item.id === year)!;
  const rangeLabel = range ? `از ${dateFormat.format(new Date(`${range.from}T00:00:00Z`))} تا ${dateFormat.format(new Date(`${range.to}T00:00:00Z`))}` : "کل سال مالی";

  function applyRange(next: DashboardRange | null) {
    if (next?.from === range?.from && next?.to === range?.to) return;
    setSummary(null); setError(""); setRange(next);
  }

  const data = preview?.summary ?? summary;
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 wrap-anywhere">
        <p className="mb-1 text-sm font-medium text-emerald-800">{organization}</p>
        <h1 className="font-modam text-2xl font-bold sm:text-3xl">سلام، {user}</h1>
      </div>
      {preview ? <Badge tone="warning">پیش‌نمایش با داده‌های نمونه · {activeYear.name}</Badge> :
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="سال مالی" className="w-auto max-w-full" value={year} onChange={event => {
            setYear(event.target.value); setRange(null); setSummary(null); setError(""); setFilterOpen(false);
          }}>
            {years.map(item => <option key={item.id} value={item.id}>{item.name} · {item.status === "OPEN" ? "باز" : "بسته"}</option>)}
          </Select>
          <Button variant="outline" aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
            <CalendarRange size={17} />بازه زمانی
          </Button>
        </div>}
    </div>
    {!preview && <div hidden={!filterOpen}>
      <DashboardDateFilter key={year} startDate={activeYear.startDate} endDate={activeYear.endDate}
        onApply={next => { applyRange(next); setFilterOpen(false); }} />
    </div>}
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-6 text-slate-600">
      <span aria-live="polite">عملکرد مالی و فعالیت‌ها · {rangeLabel}</span>
      <Link href="/dashboard/reports/profit-loss" className="font-semibold text-emerald-800">گزارش سود و زیان ←</Link>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {error ? <div role="alert" className="hs-panel text-sm text-red-700 sm:col-span-2 xl:col-span-3">{error}
        <Button variant="ghost" onClick={() => { setError(""); setAttempt(attempt + 1); }}>تلاش دوباره</Button>
      </div> : data ? <Metrics summary={data} /> : [1,2,3].map(key => <Skeleton className="h-40" key={key} />)}
      {preview ? <SalesCard sales={preview.sales} /> : <SalesOverview key={year} yearId={year} />}
    </div>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)]">
      {preview ? <PerformanceChart months={preview.months} /> :
        <MonthlyChart key={year + rangeLabel} yearId={year} range={range} />}
      <AssistantPanel key={year} name={activeYear.name} yearId={preview ? undefined : year} />
    </div>
    {data && <Activity summary={data} />}
    {preview ? <BalanceDetails data={preview.balances} /> : <BalanceOverview key={year} yearId={year} accounts={cashAccounts} />}
  </div>;
}

function Metrics({ summary }: { summary: Summary }) {
  const profit = BigInt(summary.profit);
  const amount = (value: string) => <><bdi>{money(value)}</bdi> <small className="text-xs font-normal">ریال</small></>;
  return <>
    <StatCard title="خالص درآمد" tone="success" icon={<ArrowDownLeft size={20} />} value={amount(summary.revenue)} detail="گردش حساب‌های درآمد" />
    <StatCard title="خالص هزینه" tone="warning" icon={<ArrowUpRight size={20} />} value={amount(summary.expenses)} detail="گردش حساب‌های هزینه" />
    <div className={`min-w-0 rounded-2xl p-4 text-white shadow-sm sm:p-5 ${profit < 0n ? "bg-rose-900" : "bg-[#10483e]"}`}>
      <div className="flex items-center justify-between text-sm">
        {profit < 0n ? "زیان" : "سود خالص"}
        <ChartNoAxesCombined className="rounded-xl bg-white/15 p-2" size={36} />
      </div>
      <p className="mt-3 text-xl font-bold wrap-anywhere">{amount((profit < 0n ? -profit : profit).toString())}</p>
      <p className="mt-2 text-xs leading-6 text-white/80">درآمد منهای هزینه</p>
    </div>
  </>;
}

function Activity({ summary }: { summary: Summary }) {
  const [journal, setJournal] = useState(false);
  const { recentTransactions, recentPosted, postedCount, draftCount } = summary;
  return <section className="hs-panel">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-modam text-lg font-bold">آخرین فعالیت‌ها</h2>
      <div className="flex flex-wrap gap-1 rounded-xl bg-canvas p-1">
        {["تراکنش‌ها", "اسناد حسابداری"].map((title, i) =>
          <button type="button" className="cursor-pointer rounded-lg px-3 py-2 text-sm text-slate-600 aria-pressed:bg-white aria-pressed:text-emerald-800 aria-pressed:shadow-sm"
            key={title} aria-pressed={journal === !!i} onClick={() => setJournal(!!i)}>{title}</button>)}
      </div>
    </div>
    {journal && <div className="mb-4 flex flex-wrap gap-2">
      <Badge tone="success">{postedCount.toLocaleString("fa-IR")} سند نهایی</Badge>
      <Badge tone="warning">{draftCount.toLocaleString("fa-IR")} پیش‌نویس</Badge>
    </div>}
    {journal ? <DataTable caption="آخرین اسناد نهایی" rows={recentPosted} rowKey={row => row.id} empty="سند نهایی در این بازه ثبت نشده است." columns={[
      { key: "number", label: "شماره سند", render: row => row.number.toLocaleString("fa-IR") },
      { key: "description", label: "شرح", render: row => row.description || "بدون شرح" },
      { key: "date", label: "تاریخ", render: row => dateFormat.format(new Date(row.date)) },
    ]} /> : <DataTable caption="آخرین درآمد و هزینه نهایی" rows={recentTransactions} rowKey={row => row.id} empty="درآمد یا هزینه نهایی در این بازه ثبت نشده است." columns={[
      { key: "description", label: "شرح", render: row => row.description || "بدون شرح" },
      { key: "type", label: "نوع", render: row => row.type === "INCOME" ? <Badge tone="success">درآمد</Badge> : <Badge tone="warning">هزینه</Badge> },
      { key: "date", label: "تاریخ", render: row => dateFormat.format(new Date(row.date)) },
      { key: "amount", label: "مبلغ (ریال)", render: row => <bdi className="font-bold">{money(row.amount)}</bdi> },
    ]} />}
    <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs text-slate-600">
      <span>حداکثر پنج مورد نهایی به ترتیب تاریخ</span>
      <Link className="font-semibold text-emerald-800" href={journal ? "/dashboard/journal" : "/dashboard/transactions"}>{journal ? "همه اسناد" : "همه درآمدها و هزینه‌ها"} ←</Link>
    </div>
  </section>;
}
