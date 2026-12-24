"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Search, Wallet, X, Scale } from "lucide-react";
import { toast } from "sonner";
import { Button, EmptyState, Input, Select, Skeleton, StatCard } from "@/components/ui/primitives";
import { organizationFetch as fetch } from "@/lib/organization-fetch";
import { focusTarget, useWorkspaceCommand } from "../commands";
import { TransactionForm } from "./transaction-form";
import { TransactionCard, rial } from "./transaction-card";
import { TransactionReview } from "./transaction-review";
import type { Account, Draft, Year, Operation, Posted } from "./types";

type Panel = { action: "create"; operation: Operation } | { action: "edit" | "post" | "delete"; item: Draft };
type Result = {
  transactions: (Draft | Posted)[];
  total: number; totals: Record<Operation,string>; page: number; pageSize: number;
};
type Props = { organization: string; years: Year[]; accounts: Account[]; canWrite: boolean };
const defaults = { year: "", type: "all", search: "", page: 1 };

export function Transactions({ organization, years, accounts, canWrite }: Props) {
  const [panel,setPanel] = useState<Panel | null>(null);
  const [posted,setPosted] = useState(false);
  const [filters,setFilters] = useState(defaults);
  const [term,setTerm] = useState("");
  const [revision,setRevision] = useState(0);
  const [result,setResult] = useState<{ key: string; data?: Result; error?: string }>();
  const [error,setError] = useState("");
  const [journal,setJournal] = useState<Posted["journalEntry"]>(null);
  const yearsOpen = years.filter(y => y.status === "OPEN");
  const params = new URLSearchParams({ type: filters.type, search: filters.search, page: String(filters.page), pageSize: "10" });
  if (filters.year) params.set("fiscalYearId",filters.year);
  const url = "/api/transactions" + (posted ? "/posted?" : "?") + params;
  const key = url + ":" + revision;
  const current = result?.key === key ? result : null;
  const data = current?.data;
  function openPanel(next: Panel) {
    toast.dismiss("transaction-update");
    setError(""); setPanel(next);
  }
  const refresh = () => setRevision(n => n+1);

  useWorkspaceCommand("/dashboard/transactions", ({ action }) => {
    if (!canWrite) return focusTarget("transaction-heading");
    if (!panel && (action === "INCOME" || action === "EXPENSE")) openPanel({ action: "create", operation: action });
  });
  useEffect(() => {
    const timer = setTimeout(() => setFilters(f => f.search === term.trim() ? f : { ...f, search: term.trim(), page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [term]);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url,{ cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "دریافت فهرست انجام نشد.");
        if (!controller.signal.aborted) setResult({ key, data: body });
      } catch (e) {
        if (!controller.signal.aborted) setResult({ key, error: e instanceof Error ? e.message : "اتصال به سرور برقرار نشد." });
      }
    }
    void load();
    return () => controller.abort();
  }, [url,key]);

  function update(patch: Partial<typeof filters>) {
    setFilters(f => ({ ...f, page: 1, ...patch }));
    setError(""); setJournal(null);
  }
  function showAll(isPosted: boolean) {
    setPanel(null); setPosted(isPosted); setTerm(""); update(defaults); refresh();
  }
  function close() {
    setPanel(null);
    requestAnimationFrame(() => document.getElementById("transaction-heading")?.focus({ preventScroll: true }));
  }
  const editing = panel?.action === "edit" ? panel.item : undefined;
  const filtered = filters.year || filters.search || filters.type !== "all";
  return <section className="@container space-y-5 pb-20">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-900"><Wallet/></span>
        <div className="min-w-0"><p className="mb-1 truncate text-xs text-slate-600">{organization}</p>
          <h1 className="font-modam text-2xl font-bold" id="transaction-heading" tabIndex={-1}>درآمد و هزینه</h1>
        </div>
      </div>
      {canWrite && <div className="flex w-full flex-wrap gap-2 sm:w-auto">
        <Button className="grow" onClick={() => openPanel({ action: "create", operation: "INCOME" })}><ArrowDownLeft size={18}/>ثبت درآمد</Button>
        <Button variant="outline" className="grow border-rose-200 text-rose-800" onClick={() => openPanel({ action: "create", operation: "EXPENSE" })}><ArrowUpRight size={18}/>ثبت هزینه</Button>
      </div>}
    </div>
    <div className="hs-panel space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="وضعیت تراکنش" className="flex w-full rounded-xl bg-slate-100 p-1 sm:w-auto">
          {[false,true].map(value => <button key={String(value)} type="button" aria-pressed={posted === value}
            className="min-h-10 grow rounded-lg px-4 text-sm font-bold text-slate-600 aria-pressed:bg-white aria-pressed:text-emerald-800 aria-pressed:shadow-sm"
            onClick={() => { setPosted(value); update({}); }}>{value ? "ثبت‌شده" : "پیش‌نویس"}</button>)}
        </div>
        <span className="text-xs leading-6 text-slate-600">{posted ? "هر تراکنش به سند حسابداری خود پیوند دارد." : "پیش‌نویس‌ها در گزارش‌ها محاسبه نمی‌شوند و مانع بستن سال مالی هستند."}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 @[42rem]:grid-cols-[2fr_1fr_1fr]">
        <div className="relative col-span-2 @[42rem]:col-span-1">
          <Search size={17} className="absolute top-3.5 right-3 text-slate-500"/>
          <Input id="transaction-search" aria-label="جست‌وجوی شرح" className="px-10" value={term} maxLength={150} placeholder="جست‌وجو در شرح تراکنش‌ها" onChange={e => setTerm(e.target.value)}/>
          {term && <button className="absolute inset-y-0 left-0 px-3" aria-label="پاک کردن جست‌وجو" onClick={() => setTerm("")}><X size={15}/></button>}
        </div>
        <Select aria-label="نوع تراکنش" value={filters.type} onChange={e => update({type:e.target.value})}>
          <option value="all">همه انواع</option><option value="income">درآمد</option><option value="expense">هزینه</option>
        </Select>
        <Select aria-label="سال مالی" value={filters.year} onChange={e => update({year:e.target.value})}>
          <option value="">همه سال‌ها</option>{years.map(y => <option key={y.id} value={y.id}>{y.name} · {y.status === "OPEN" ? "باز" : "بسته"}</option>)}
        </Select>
      </div>
    </div>
    {journal && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">ثبت نهایی انجام شد. <Link className="font-bold underline" href={"/dashboard/journal#journal-" + journal.id}>مشاهده سند شماره {journal.number.toLocaleString("fa-IR")}</Link></p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-900">{error} <Link href="/dashboard/journal" className="underline">اسناد حسابداری</Link></p>}
    {!current ? <div role="status" aria-label="در حال دریافت تراکنش‌ها" className="space-y-4"><Skeleton className="h-28"/><Skeleton className="h-48"/></div> :
      current.error ? <div role="alert" className="hs-panel flex flex-wrap items-center justify-between gap-2 text-sm text-red-800">{current.error}<Button variant="outline" onClick={refresh}>تلاش دوباره</Button></div> :
      data && <>
        <div className="grid grid-cols-2 gap-3 @[42rem]:grid-cols-3">
          <StatCard title="جمع درآمد" tone="success" icon={<ArrowDownLeft size={17}/>} value={rial(data.totals.INCOME)}/>
          <StatCard title="جمع هزینه" tone="danger" icon={<ArrowUpRight size={17}/>} value={rial(data.totals.EXPENSE)}/>
          <div className="col-span-2 rounded-2xl bg-teal-950 p-4 text-white sm:p-5 @[42rem]:col-span-1">
            <div className="flex items-center justify-between text-sm">تفاوت درآمد و هزینه<span className="rounded-xl bg-white/10 p-2"><Scale size={17}/></span></div>
            <p className="mt-3 text-xl font-bold wrap-anywhere">{rial(BigInt(data.totals.INCOME)-BigInt(data.totals.EXPENSE))}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
          <span>{data.total.toLocaleString("fa-IR")} تراکنش {posted ? "ثبت‌شده" : "پیش‌نویس"}</span><span className="h-px grow bg-slate-200"/>
          {filtered && <button className="text-emerald-800" onClick={() => { setTerm(""); update(defaults); }}>پاک کردن فیلترها</button>}
        </div>
        {!data.transactions.length ? <div className="hs-panel"><EmptyState title="تراکنشی پیدا نشد"
          description={filtered ? "فیلترها یا عبارت جست‌وجو را تغییر دهید." : posted ? "پس از تأیید سند، تراکنش اینجا نمایش داده می‌شود." : canWrite ? "برای شروع، ثبت درآمد یا ثبت هزینه را انتخاب کنید." : "پیش‌نویسی برای نمایش وجود ندارد."}/></div> :
          <ul className="grid items-start gap-4 @[50rem]:grid-cols-2">{data.transactions.map(item =>
            <TransactionCard key={item.id} item={item} canWrite={canWrite} onAction={(item,action) => openPanel({ action,item })}/>)}</ul>}
        {(data.page > 1 || data.total > data.pageSize) && <div className="flex items-center justify-between text-sm">
          <Button variant="outline" disabled={data.page <= 1} onClick={() => update({page:data.page-1})}>قبلی</Button>
          صفحه {data.page.toLocaleString("fa-IR")} از {Math.max(1,Math.ceil(data.total/data.pageSize)).toLocaleString("fa-IR")}
          <Button variant="outline" disabled={data.page*data.pageSize >= data.total} onClick={() => update({page:data.page+1})}>بعدی</Button>
        </div>}
      </>}
    {canWrite && panel && (panel.action === "create" || panel.action === "edit" ?
      <TransactionForm initial={editing} operation={panel.action === "create" ? panel.operation : panel.item.type}
        years={yearsOpen} accounts={accounts} onCancel={() => { close(); if (editing) refresh(); }}
        onSaved={() => { showAll(false); toast.success(editing ? "تغییرات ذخیره شد." : "پیش‌نویس ذخیره شد.", { id: "transaction-update" }); }}/> :
      <TransactionReview draft={panel.item} action={panel.action} onClose={close}
        onFailure={message => { close(); setError(message); refresh(); }}
        onDone={entry => {
          if (entry) { showAll(true); setJournal(entry); }
          else {
            close(); toast.success("پیش‌نویس حذف شد.", { id: "transaction-update" });
            if (data?.transactions.length === 1 && data.page > 1) update({page:data.page-1});
            refresh();
          }
        }}/>)}
  </section>;
}
