"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button, EmptyState } from "@/components/ui/primitives";
import { organizationFetch as fetch } from "@/lib/organization-fetch";
import type { InvoiceLineAmounts } from "@/lib/invoice-calculation";
import { InvoiceFilters, type InvoiceStatus } from "../invoices/invoice-filters";
import type { DebitAccount, Year } from "../invoices/types";

type Purchase = {
  id: string; date: string; description: string | null; supplierReference: string;
  supplier: { name: string }; fiscalYear: Pick<Year,"name" | "status">;
  status: "DRAFT" | "ISSUED"; journalEntry: { id: string; number: number } | null;
  payable: DebitAccount | null; taxAccount: DebitAccount | null;
  totals: InvoiceLineAmounts; lines: {
    position: number; productName: string; quantity: string; unitPrice: string;
    amounts: InvoiceLineAmounts; debitAccount: DebitAccount;
  }[];
};
type Result = { key: string; error?: string; invoices: Purchase[]; total: number };
const formatDate = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "UTC" });
const money = (value: string) => BigInt(value).toLocaleString("fa-IR");
const account = (a: DebitAccount) => a.code + " · " + a.name;
const pageSize = 10;
const uncertain = "نتیجه ثبت نامشخص است. ابتدا فاکتورهای ثبت‌شده و اسناد را بررسی کنید.";

export function PurchaseList({ years, canWrite }: { years: Year[]; canWrite: boolean }) {
  const [year,setYear] = useState("");
  const [status,setStatus] = useState<InvoiceStatus>("draft");
  const [page,setPage] = useState(1);
  const [revision,reload] = useState(0);
  const [result,setResult] = useState<Result>();
  const [review,setReview] = useState("");
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), status: status.toUpperCase() });
  if (year) params.set("fiscalYearId",year);
  const query = params.toString();
  const key = query + ":" + revision;
  const current = result?.key === key ? result : null;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/purchase-invoices?" + query, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error();
        if (!controller.signal.aborted) setResult({ ...data, key });
      } catch {
        if (!controller.signal.aborted) setResult({ key, error: "دریافت فاکتورهای خرید انجام نشد.", invoices: [], total: 0 });
      }
    }
    void load();
    return () => controller.abort();
  }, [key,query]);

  function change(tab: InvoiceStatus, yearId: string, pageNumber = 1) {
    setStatus(tab); setYear(yearId); setPage(pageNumber); setReview(""); setError("");
  }
  async function post(invoice: Purchase) {
    if (pending || !invoice.payable || review !== invoice.id) return;
    setPending(true);
    try {
      const response = await fetch("/api/purchase-invoices/" + invoice.id + "/post", {
        method: "POST", headers: { "x-expected-payable-id": invoice.payable.id },
      });
      const data = await response.json();
      if (!response.ok) setError(response.status >= 500 ? uncertain : data.error || "ثبت خرید انجام نشد.");
      else {
        toast.success("خرید ثبت شد. شماره سند " + data.journal.number.toLocaleString("fa-IR"));
        change("issued", year);
      }
    } catch { setError(uncertain); }
    finally { setReview(""); setPending(false); reload(v => v + 1); }
  }
  return <section className="hs-panel space-y-4 text-sm">
    <InvoiceFilters purchase years={years} year={year} status={status} pending={pending} onChange={change}/>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
    {!current ? <p role="status">در حال دریافت فاکتورها…</p> :
      current.error ? <div role="alert">{current.error} <Button variant="outline" onClick={() => reload(v => v+1)}>تلاش دوباره</Button></div> :
      !current.total ? <EmptyState title="خریدی در این فهرست نیست" description="وضعیت یا سال مالی دیگری انتخاب کنید."/> :
      <>
        <p className="text-slate-600">{current.total.toLocaleString("fa-IR")} فاکتور خرید</p>
        {current.invoices.map(invoice => {
          const draft = invoice.status === "DRAFT";
          const open = review === invoice.id;
          const totals = invoice.totals;
          return <article key={invoice.id} className="space-y-4 rounded-2xl border border-slate-200 p-4 wrap-anywhere">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="font-modam text-lg font-bold">{invoice.supplier.name}</h2>
                <p className="mt-1 text-slate-600">شماره <bdi>{invoice.supplierReference}</bdi> · {formatDate.format(new Date(invoice.date))} · {invoice.fiscalYear.name}</p>
              </div>
              <strong className="rounded-xl bg-violet-50 px-3 py-2 text-lg text-violet-900">{money(totals.total)} ریال</strong>
            </div>
            {invoice.description && <p>{invoice.description}</p>}
            {invoice.journalEntry && <div className="flex flex-wrap gap-4 font-semibold text-emerald-800">
              <Link href={"/dashboard/journal#journal-" + invoice.journalEntry.id}>مشاهده سند شماره {invoice.journalEntry.number.toLocaleString("fa-IR")} ←</Link>
              <Link href="/dashboard/supplier-payments">پرداخت به تأمین‌کنندگان ←</Link>
            </div>}
            <Button disabled={pending} variant={open || !draft ? "outline" : "primary"} aria-expanded={open}
              onClick={() => { setReview(open ? "" : invoice.id); setError(""); }}>
              {open ? "بستن جزئیات" : draft && canWrite ? "پیش‌نمایش و ثبت خرید" : "مشاهده اقلام"}
            </Button>
            {open && <div className="space-y-3 rounded-xl bg-slate-50 p-4 leading-7">
              <h3 className="font-bold">جزئیات خرید (ریال)</h3>
              {invoice.lines.map(l => <div key={l.position} className="border-b border-slate-200 pb-2">
                <p className="font-semibold">{l.productName} · <bdi>{l.quantity}</bdi> × {money(l.unitPrice)}</p>
                <p>تخفیف {money(l.amounts.discountAmount)} · مالیات {money(l.amounts.taxAmount)} · جمع {money(l.amounts.total)}</p>
                <p>بدهکار {account(l.debitAccount)} ‌‌· {money(l.amounts.taxableAmount)}</p>
              </div>)}
              <p>جمع اقلام {money(totals.subtotal)} · تخفیف {money(totals.discountAmount)} · مالیات {money(totals.taxAmount)}</p>
              {invoice.taxAccount && <p>بدهکار مالیات {account(invoice.taxAccount)} · {money(totals.taxAmount)}</p>}
              {draft && <>
                {invoice.payable ? <p className="font-bold">بستانکار {account(invoice.payable)} · {money(totals.total)} ریال</p> :
                  <Link className="text-amber-900 underline" href="/dashboard/parties">اتصال حساب پرداختنی تأمین‌کننده در دفتر اشخاص</Link>}
                {invoice.fiscalYear.status !== "OPEN" ? <p>سال مالی بسته است.</p> : totals.total === "0" ? <p>مبلغ خرید باید مثبت باشد.</p> :
                  canWrite && invoice.payable && <>
                    <p>با تأیید، سند خرید و بدهی ثبت می‌شود. پرداخت را جداگانه ثبت کنید.</p>
                    <Button loading={pending} onClick={() => void post(invoice)}>تأیید و ثبت سند خرید</Button>
                  </>}
              </>}
            </div>}
          </article>;
        })}
        {current.total > pageSize && <div className="flex items-center justify-between">
          <Button variant="outline" disabled={pending || page === 1} onClick={() => change(status,year,page-1)}>قبلی</Button>
          صفحه {page.toLocaleString("fa-IR")}
          <Button variant="outline" disabled={pending || page*pageSize >= current.total} onClick={() => change(status,year,page+1)}>بعدی</Button>
        </div>}
      </>}
  </section>;
}
