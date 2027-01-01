"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronDown, Landmark, PackageOpen } from "lucide-react";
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

const quantity = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 });

function PurchaseDetails({ invoice }: { invoice: Purchase }) {
  const { lines, totals, taxAccount } = invoice;
  const debits = new Map<string, bigint>();
  for (const line of lines) {
    const label = account(line.debitAccount);
    debits.set(label, (debits.get(label) ?? 0n) + BigInt(line.amounts.taxableAmount));
  }

  return <section aria-label="جزئیات خرید" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
    <header className="flex items-center gap-3 border-b border-violet-100 bg-violet-50/70 px-5 py-4">
      <span className="grid size-10 place-items-center rounded-xl bg-violet-100 text-violet-700"><PackageOpen size={21}/></span>
      <h3 className="font-modam text-base font-bold text-slate-900">اقلام فاکتور</h3>
      <span className="rounded-full border border-violet-200 bg-white px-2.5 py-1 text-xs font-semibold text-violet-800">{lines.length.toLocaleString("fa-IR")} ردیف</span>
      <span className="mr-auto text-xs text-slate-600">مبالغ به ریال</span>
    </header>
    <div className="overflow-x-auto">
      <table aria-label="اقلام فاکتور خرید" className="w-full min-w-[680px] text-right tabular-nums">
        <thead className="bg-slate-50 text-xs text-slate-600">
          <tr className="[&>th]:px-4 [&>th]:py-3 [&>th]:font-medium">
            <th scope="col">کالا یا خدمت</th>
            <th scope="col" className="text-center">تعداد</th>
            <th scope="col" className="text-left">قیمت واحد</th>
            <th scope="col" className="text-left">تخفیف</th>
            <th scope="col" className="text-left">مالیات</th>
            <th scope="col" className="text-left">مبلغ نهایی</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-slate-700">
          {lines.map((line, index) => <tr key={line.position} className="transition-colors hover:bg-violet-50/40 [&>td]:whitespace-nowrap [&>td]:px-4 [&>td]:py-4 [&>td]:text-left">
            <th scope="row" className="min-w-48 max-w-80 px-4 py-4 font-semibold text-slate-900">
              <div className="flex items-start gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs text-slate-600">{(index + 1).toLocaleString("fa-IR")}</span>
                <div className="leading-6">{line.productName}
                  {debits.size > 1 && <p className="text-xs font-normal text-slate-500">{account(line.debitAccount)}</p>}
                  {line.amounts.taxAmount !== "0" && <p className="text-xs font-normal text-slate-500">پیش از مالیات {money(line.amounts.taxableAmount)}</p>}
                </div>
              </div>
            </th>
            <td><span className="block text-center">{quantity.format(Number(line.quantity))}</span></td>
            <td>{money(line.unitPrice)}</td>
            <td className={line.amounts.discountAmount === "0" ? "text-slate-400" : "text-emerald-700"}>{money(line.amounts.discountAmount)}</td>
            <td className={line.amounts.taxAmount === "0" ? "text-slate-400" : ""}>{money(line.amounts.taxAmount)}</td>
            <td className="font-bold text-slate-950">{money(line.amounts.total)}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <div className="flex flex-wrap items-start justify-between gap-6 border-t border-slate-200 bg-slate-50/70 p-5">
      <div className="min-w-0 flex-1 space-y-3">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Landmark size={17} className="text-violet-600"/>حساب‌های بدهکار</h4>
        <dl className="max-w-sm space-y-2 text-xs leading-6 text-slate-600">
          {Array.from(debits, ([label, amount]) => <div key={label} className="flex flex-wrap justify-between gap-x-4">
            <dt>{label}</dt><dd className="font-semibold">{amount.toLocaleString("fa-IR")}</dd>
          </div>)}
          {taxAccount && <div className="flex flex-wrap justify-between gap-x-4"><dt>مالیات · {account(taxAccount)}</dt><dd>{money(totals.taxAmount)}</dd></div>}
        </dl>
      </div>
      <dl className="w-80 max-w-full space-y-2 text-sm tabular-nums text-slate-600 [&>div]:flex [&>div]:items-center [&>div]:justify-between [&>div]:gap-3">
        <div><dt>جمع اقلام</dt><dd>{money(totals.subtotal)}</dd></div>
        <div><dt>تخفیف</dt><dd className="text-emerald-700">{money(totals.discountAmount)}</dd></div>
        <div><dt>مالیات</dt><dd>{money(totals.taxAmount)}</dd></div>
        <div className="mt-3 rounded-xl bg-violet-700 px-4 py-3 font-bold text-white">
          <dt>جمع فاکتور</dt><dd className="text-lg">{money(totals.total)} <span className="text-xs font-normal">ریال</span></dd>
        </div>
      </dl>
    </div>
  </section>;
}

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
            <Button disabled={pending} variant={open || !draft ? "outline" : "primary"} aria-expanded={open} aria-controls={open ? "purchase-" + invoice.id : undefined}
              onClick={() => { setReview(open ? "" : invoice.id); setError(""); }}>
              {open ? "بستن جزئیات" : draft && canWrite ? "پیش‌نمایش و ثبت خرید" : "مشاهده اقلام"}
              <ChevronDown size={16} className={open ? "rotate-180" : ""}/>
            </Button>
            {open && <div id={"purchase-" + invoice.id} className="space-y-3 leading-7">
              <PurchaseDetails invoice={invoice}/>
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
