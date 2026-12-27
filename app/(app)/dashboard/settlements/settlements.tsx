"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, BookOpen, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button, Input, Select, EmptyState } from "@/components/ui/primitives";
import { organizationFetch } from "@/lib/organization-fetch";
import { focusTarget, useWorkspaceCommand } from "../commands";
import { available, dateText, methods, Pages, positive, rial, usePage, type Entry, type Page, type Props } from "./shared";
import { SettlementForm, type RequestData } from "./settlement-form";
import { PurchaseAllocation } from "./purchase-allocation";

type History = Page & { sum: string; receipts?: Entry[]; payments?: Entry[] };

export function Settlements(props: Props) {
  const { incoming, storageKey, canWrite } = props;
  const route = incoming ? "receipts" : "supplier-payments";
  const label = incoming ? "دریافت" : "پرداخت";
  const title = incoming ? "دریافت از مشتریان" : "پرداخت به تأمین‌کنندگان";
  const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
  const [creating,setCreating] = useState(false);
  const [payment,setPayment] = useState<Entry>();
  const [term,setTerm] = useState("");
  const [search,setSearch] = useState("");
  const [method,setMethod] = useState("");
  const [page,setPage] = useState(1);
  const [recovery,setRecovery] = useState<RequestData>();
  const [storage,setStorage] = useState<"loading" | "ready" | "failed">("loading");
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const [saved,setSaved] = useState<Entry>();
  const busy = useRef(false);
  const params = new URLSearchParams({page:String(page),pageSize:"10",search});
  if (method) params.set("method",method);
  const {data,status,refresh} = usePage<History>("/api/" + route + "?" + params);
  const items = data?.receipts ?? data?.payments ?? [];
  useEffect(() => {
    const timer = setTimeout(() => { if (term.trim() !== search) { setSearch(term.trim()); setPage(1); } },300);
    return () => clearTimeout(timer);
  },[term,search]);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = sessionStorage.getItem(storageKey);
        if (raw !== null) {
          const value = JSON.parse(raw);
          if (!value || typeof value.requestKey !== "string" || typeof value.amount !== "string" || !positive(value.amount) || (incoming && !Array.isArray(value.allocations))) throw Error();
          setRecovery(value);
        }
        setStorage("ready");
      } catch { setStorage("failed"); }
    });
    return () => { active = false; };
  },[storageKey,incoming]);
  function showForm(open: boolean) {
    setError(""); setSaved(undefined); setCreating(open);
    requestAnimationFrame(() => focusTarget("settlement-heading"));
  }
  useWorkspaceCommand("/dashboard/" + route, () => {
    if (canWrite && !pending && !creating && !recovery) showForm(true);
    else focusTarget("settlement-heading");
  });

  async function send(payload: RequestData) {
    if (busy.current) return;
    try { sessionStorage.setItem(storageKey,JSON.stringify(payload)); }
    catch { setError("مرورگر امکان نگهداری درخواست را ندارد. ثبت انجام نشد."); return; }
    busy.current = true; setPending(true); setError("");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),30000);
    try {
      const response = await organizationFetch("/api/" + route,{
        method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(payload), signal:controller.signal,
      });
      const body = await response.json();
      if (!response.ok) {
        if (response.status >= 500) throw Error();
        if (!recovery) sessionStorage.removeItem(storageKey);
        setError(body.error || "ثبت انجام نشد."); refresh(); return;
      }
      const entry = incoming ? body.receipt : body.payment;
      if (!entry?.journalEntry) throw Error();
      sessionStorage.removeItem(storageKey);
      setRecovery(undefined); showForm(false); setSaved(entry);
      setPage(1); setTerm(""); setSearch(""); setMethod(""); refresh();
      if (body.replay) toast.success("نتیجه درخواست قبلی بازیابی شد.");
    } catch {
      setRecovery(payload); setCreating(false); refresh();
      setError("نتیجه ثبت نامشخص است. سوابق را بررسی کنید و در صورت نیاز همین درخواست را دوباره بفرستید.");
    } finally { clearTimeout(timer); busy.current = false; setPending(false); }
  }
  const editing = canWrite && creating && !recovery && storage === "ready";
  return <section className="@container space-y-5 pb-24">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className={"grid size-12 shrink-0 place-items-center rounded-2xl " + (incoming ? "bg-emerald-100 text-emerald-800" : "bg-violet-100 text-violet-800")}><Icon/></span>
        <div className="min-w-0"><p className="mb-1 truncate text-xs text-slate-600">{props.organization}</p>
          <h1 className="font-modam text-2xl font-bold" tabIndex={-1} id="settlement-heading">{editing ? "ثبت " + label + " جدید" : title}</h1>
        </div>
      </div>
      {!editing && canWrite && !recovery && storage === "ready" && <Button id="new-settlement" onClick={() => showForm(true)}><Plus size={18}/>{label} جدید</Button>}
    </div>
    {!canWrite && <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">{incoming ? "نقش مشاهده‌گر اجازه ثبت دریافت ندارد." : "نقش مشاهده‌گر اجازه ثبت پرداخت ندارد."}</p>}
    {canWrite && storage === "failed" && <p role="alert" className="hs-panel text-red-800">اطلاعات درخواست قبلی یا حافظه نشست در دسترس نیست. پیش از ادامه سوابق را بررسی کنید.</p>}
    {canWrite && recovery && <div className="hs-panel space-y-3 text-sm leading-7">
      <h2 className="font-bold">درخواست با نتیجه نامشخص · {rial(recovery.amount)}</h2>
      <p>{props.parties.find(p => p.id === recovery.partyId)?.name} · {recovery.date && dateText(recovery.date)} · تلاش مجدد با همان شناسه انجام می‌شود.</p>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <div className="flex flex-wrap gap-2"><Button loading={pending} onClick={() => void send(recovery)}>بررسی دوباره همین درخواست</Button>
        <Button variant="outline" disabled={pending} onClick={() => {
          if (!window.confirm("سوابق و اسناد را بررسی کرده‌اید و می‌خواهید درخواست قبلی را کنار بگذارید؟")) return;
          try { sessionStorage.removeItem(storageKey); setRecovery(undefined); showForm(false); } catch { setStorage("failed"); }
        }}>کنار گذاشتن پس از بررسی</Button></div>
      <Link href="/dashboard/journal" className="text-emerald-800 underline">مشاهده اسناد حسابداری</Link>
    </div>}
    {editing ? <SettlementForm {...props} pending={pending} error={error} onSend={send} onCancel={() => showForm(false)} clearError={() => setError("")}/> : <>
      {saved && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{label} ثبت شد. <Link className="font-semibold underline" href={"/dashboard/journal#journal-" + saved.journalEntryId}>مشاهده سند شماره {saved.journalEntry.number.toLocaleString("fa-IR")}</Link></p>}
      <div className="hs-panel grid items-center gap-3 @[42rem]:grid-cols-[1fr_12rem]">
        <div className="relative">
          <Search size={17} className="absolute top-3.5 right-3 text-slate-500"/>
          <Input className="px-10" value={term} maxLength={150} onChange={e => setTerm(e.target.value)} aria-label="جست‌وجوی نام یا شرح" placeholder="جست‌وجوی نام یا شرح…"/>
          {term && <button className="absolute inset-y-0 left-0 px-3" aria-label="پاک کردن جست‌وجو" onClick={() => setTerm("")}><X size={15}/></button>}
        </div>
        <Select aria-label="روش تسویه" value={method} onChange={e => { setMethod(e.target.value); setPage(1); }}>
          <option value="">همه روش‌ها</option>{Object.entries(methods).map(([v,name]) => <option key={v} value={v}>{name}</option>)}
        </Select>
      </div>
      {status}
      {data && <>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-teal-950 px-5 py-4 text-white">
          <h2 className="text-sm">{data.total.toLocaleString("fa-IR")} {label} ثبت‌شده</h2>
          <strong className="text-xl wrap-anywhere"><small className="me-2 text-xs text-teal-100">جمع {label}‌ها</small>{rial(data.sum)}</strong>
        </div>
        {!items.length ? <div className="hs-panel"><EmptyState title={label + "ی پیدا نشد"} description={search || method ? "عبارت جست‌وجو یا روش تسویه را تغییر دهید." : "پس از ثبت سند، سوابق اینجا نمایش داده می‌شوند."}/></div> :
          <ul className="grid items-start gap-4 @[50rem]:grid-cols-2">{items.map(item => <li key={item.id} data-settlement={item.id} className="hs-panel space-y-4 text-sm wrap-anywhere">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="font-modam text-lg font-bold">{item.party.name}</h3>
                <p className="mt-1 text-xs text-slate-600">{dateText(item.date)} · {methods[item.method]}</p></div>
              <strong className={"rounded-xl px-3 py-2 text-lg " + (incoming ? "bg-emerald-50 text-emerald-900" : "bg-violet-50 text-violet-900")}>{rial(item.amount)}</strong>
            </div>
            <p className="text-slate-600">حساب تسویه · <bdi>{item.settlementAccount.code}</bdi> · {item.settlementAccount.name}</p>
            {item.description && <p>{item.description}</p>}
            <details className="rounded-xl bg-slate-50 p-3">
              <summary className="cursor-pointer font-semibold">{incoming ? "فاکتورهای فروش · " + item.allocations.length.toLocaleString("fa-IR") : "مانده تخصیص‌نیافته · " + rial(available(item))}</summary>
              {incoming ? item.allocations.map(a => <p key={a.invoiceId} className="mt-3">فاکتور شماره {a.invoice.number.toLocaleString("fa-IR")} · {rial(a.amount)}</p>) :
                item.purchases?.length ? item.purchases.map(a => <p key={a.invoiceId} className="mt-3">خرید <bdi>{a.reference}</bdi> · {rial(a.amount)}</p>) :
                <p className="mt-3">تاکنون به فاکتور خرید تخصیص نیافته است.</p>}
            </details>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              {item.journalEntry && <Link className="inline-flex min-h-11 items-center gap-2 font-semibold text-emerald-800" href={"/dashboard/journal#journal-" + item.journalEntryId}><BookOpen size={16}/>سند شماره {item.journalEntry.number.toLocaleString("fa-IR")}</Link>}
              {!incoming && canWrite && item.open && available(item)>0n && <Button variant="outline" onClick={() => setPayment(item)}>تخصیص به خرید</Button>}
            </div>
          </li>)}</ul>}
        <Pages data={data} change={setPage}/>
      </>}
    </>}
    {payment && <PurchaseAllocation payment={payment} close={() => { setPayment(undefined); refresh(); }}/>}
  </section>;
}
