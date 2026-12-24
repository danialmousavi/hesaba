"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";

import { useEffect, useRef, useState } from "react";
import { InvoiceFilters } from "./invoice-filters";
import { BookOpen, CircleOff, ListOrdered, PackageOpen, PencilLine, Printer, ReceiptText, Stamp, Trash2 } from "lucide-react";
import { SalesSummary, invoiceDate, money } from "./sales-summary";
import { Button, EmptyState, Skeleton } from "@/components/ui/primitives";
import Link from "next/link";
import { toast } from "sonner";
import { IssuePreview, type ReviewStep } from "./issue-preview";
import { CancelPreview } from "./cancel-preview";
import type { Customer, Invoice, IssueAccount, Year } from "./types";

type Result = { invoices: Invoice[]; total: number; page: number; pageSize: number };

export function InvoiceList({ years, customers, accounts, canWrite, revision, onChanged, onEdit }: { years: Year[]; customers: Customer[]; accounts: IssueAccount[]; canWrite: boolean; revision: number; onChanged: () => void; onEdit: (invoice: Invoice) => void; }) {
  const [year, setYear] = useState("");
  const [status, setStatus] = useState<"draft" | "issued" | "cancelled">("draft");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: Result; error?: string } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [review, setReview] = useState<{ id: string; step: ReviewStep } | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const cancelInFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const params = new URLSearchParams({ page: String(page), status });
  if (year) params.set("fiscalYearId", year);
  const query = params.toString();
  const key = `${query}:${revision}:${attempt}`;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/invoices?${query}`, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "دریافت فاکتورها انجام نشد.");
        if (!controller.signal.aborted) setResult({ key, data });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : "ارتباط با سرور برقرار نشد." });
      }
    }
    void load();
    return () => controller.abort();
  }, [query, key]);

  async function remove(id: string) {
    setPending(true); setMessage(""); setActionError("");
    try {
      const response = await fetch(`/api/invoices/${encodeURIComponent(id)}`, { method: "DELETE" });
      const body = await response.json();
      if (!response.ok) { setActionError(body.error || "حذف پیش‌نویس انجام نشد."); return; }
      setConfirmId(null); setMessage("پیش‌نویس حذف شد.");
      if (result?.key === key && result.data?.invoices.length === 1 && page > 1) setPage((value) => value - 1);
      onChanged();
    } catch { setActionError("پاسخ سرور دریافت نشد؛ فهرست را به‌روز کنید."); onChanged(); }
    finally { setPending(false); }
  }

  async function issue(invoice: Invoice, revenueAccountId: string, taxAccountId: string | null) {
    setPending(true); setMessage(""); setActionError("");
    try {
      const response = await fetch(`/api/invoices/${encodeURIComponent(invoice.id)}/issue`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ revision: invoice.revision, revenueAccountId, taxAccountId }) });
      const body = await response.json();
      if (!response.ok) {
        setActionError(response.status >= 500 ? "نتیجه صدور نامشخص است؛ پیش از تلاش دوباره فاکتورهای صادرشده و اسناد حسابداری را بررسی کنید." : body.error || "صدور فاکتور انجام نشد.");
        if (response.status === 409 || response.status >= 500) { setReview(null); onChanged(); }
        return;
      }
      setReview(null); setPage(1); setStatus("issued");
      setMessage(`فاکتور شماره ${Number(body.invoice.number).toLocaleString("fa-IR")} صادر شد و سند شماره ${Number(body.journal.number).toLocaleString("fa-IR")} ثبت شد.`);
      onChanged();
    } catch {
      setReview(null); setActionError("پاسخ سرور دریافت نشد؛ پیش از تلاش دوباره فاکتورهای صادرشده و اسناد حسابداری را بررسی کنید."); onChanged();
    } finally { setPending(false); }
  }

  async function cancelInvoice(invoice: Invoice, date: string, reason: string) {
    if (cancelInFlight.current) return;
    cancelInFlight.current = true; setPending(true); setMessage(""); setActionError("");
    try {
      const response = await fetch(`/api/invoices/${encodeURIComponent(invoice.id)}/cancel`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ revision: invoice.revision, date, reason }) });
      const body = await response.json();
      if (!response.ok) {
        setActionError(response.status >= 500 ? "نتیجه ابطال نامشخص است؛ پیش از تلاش دوباره فاکتورهای ابطال‌شده و اسناد حسابداری را بررسی کنید." : body.error || "ابطال فاکتور انجام نشد.");
        if (response.status === 409 || response.status >= 500) { setCancelId(null); onChanged(); }
        return;
      }
      setCancelId(null); setPage(1); setStatus("cancelled");
      setMessage(`فاکتور شماره ${Number(body.invoice.number).toLocaleString("fa-IR")} باطل شد و سند برگشتی شماره ${Number(body.journal.number).toLocaleString("fa-IR")} ثبت شد.`);
      onChanged();
    } catch {
      setCancelId(null); setActionError("پاسخ سرور دریافت نشد؛ نتیجه ابطال نامشخص است. پیش از تلاش دوباره فاکتورهای ابطال‌شده و اسناد حسابداری را بررسی کنید."); onChanged();
    } finally { cancelInFlight.current = false; setPending(false); }
  }

  const current = result?.key === key ? result : null;
  const data = current?.data;
  const selected = data?.invoices.find(item => item.id === review?.id);
  const isOpen = (item: Invoice) => years.some(y => y.id === item.fiscalYearId && y.status === "OPEN");
  function reset() {
    setConfirmId(null); setCancelId(null); setReview(null); setActionError(""); setMessage("");
  }
  function preview(invoice: Invoice, step: ReviewStep, button: HTMLButtonElement) {
    toast.dismiss("sales-draft");
    reset(); opener.current = button; setReview({ id: invoice.id, step });
  }

  return <section className="@container min-w-0 space-y-4">
    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <InvoiceFilters years={years} year={year} status={status} pending={pending} onChange={(tab, yearId) => {
        reset(); setYear(yearId); setStatus(tab); setPage(1);
      }}/>
    </div>
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{message}</p>}
    {actionError && !selected && <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm leading-7 text-red-800">
      <p>{actionError}</p>
      <button type="button" className="me-4 font-bold underline" onClick={() => { reset(); setAttempt(v => v+1); }}>به‌روزرسانی فهرست</button>
      <Link href="/dashboard/journal" className="font-bold underline">اسناد حسابداری</Link>
    </div>}
    {!current ? <div role="status" aria-label="در حال دریافت فاکتورها" className="grid gap-4 @[52rem]:grid-cols-2">
      <Skeleton className="h-64 rounded-3xl"/><Skeleton className="h-64 rounded-3xl"/>
    </div> : current.error ? <div role="alert" className="hs-panel flex flex-wrap items-center justify-between gap-2 text-sm text-red-800">
      {current.error}<Button variant="outline" onClick={() => setAttempt(v => v+1)}>تلاش دوباره</Button>
    </div> : data && <>
      {!data.invoices.length ? <div className="hs-panel py-12">
        <ReceiptText aria-hidden className="mx-auto mb-2 text-slate-400" size={40} strokeWidth={1.4}/>
        <EmptyState title={status === "draft" ? "پیش‌نویسی پیدا نشد" : status === "issued" ? "فاکتور صادرشده‌ای پیدا نشد" : "فاکتور باطل‌شده‌ای پیدا نشد"}
          description={year ? "برای دیدن فاکتورهای بیشتر، همه سال‌های مالی را انتخاب کنید." : status === "draft" && canWrite ? "برای شروع، فاکتور فروش جدید بسازید." : "فاکتورهای این بخش پس از ثبت عملیات نمایش داده می‌شوند."}/>
      </div> : <>
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <span>{data.total.toLocaleString("fa-IR")} فاکتور</span><span className="h-px flex-1 bg-slate-200"/><span className="text-xs">مبالغ به ریال</span>
        </div>
        <ul className="grid items-start gap-4 @[52rem]:grid-cols-2">
          {data.invoices.map(invoice => {
            const fiscal = years.find(y => y.id === invoice.fiscalYearId);
            const draft = invoice.status === "DRAFT";
            const editable = draft && canWrite && fiscal?.status === "OPEN";
            const cancellation = invoice.cancellation;
            return <li key={invoice.id} data-invoice-id={invoice.id}
              className="min-w-0 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm motion-safe:transition-shadow hover:shadow-md sm:p-5">
              <SalesSummary invoice={invoice} year={fiscal?.name}/>
              <div className="my-4 rounded-2xl bg-slate-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">مبلغ فاکتور</span>
                  <strong className="text-2xl wrap-anywhere text-slate-950">{money(invoice.totals.total)} <small className="text-xs font-medium text-slate-600">ریال</small></strong>
                </div>
                <div className="mt-3 flex items-center gap-2 border-t border-dashed border-slate-300 pt-3 text-xs text-slate-600">
                  <PackageOpen size={16} className="shrink-0"/>
                  <span className="truncate">{invoice.lines.map(l => l.productName).join("، ")}</span>
                  <span className="ms-auto shrink-0 font-semibold">{invoice.lines.length.toLocaleString("fa-IR")} ردیف</span>
                </div>
              </div>
              {invoice.description && <p className="mb-3 line-clamp-2 text-sm leading-6 wrap-anywhere text-slate-600">{invoice.description}</p>}
              {invoice.journalEntryId && <Link className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 hover:underline"
                href={"/dashboard/journal#journal-" + invoice.journalEntryId}><BookOpen size={16}/>مشاهده سند اصلی</Link>}
              {cancellation && <div className="mb-3 rounded-xl bg-rose-50 p-3 text-sm leading-7 wrap-anywhere text-rose-900">
                <p>دلیل ابطال: {cancellation.reason}</p>
                <p>{invoiceDate(cancellation.reversalEntry.date)} · {cancellation.actorName}</p>
                <Link href={"/dashboard/journal#journal-" + cancellation.reversalEntryId} className="font-bold underline">مشاهده سند برگشتی شماره {cancellation.reversalEntry.number.toLocaleString("fa-IR")}</Link>
              </div>}
              <div className="flex flex-wrap items-center justify-between gap-1">
                <Button variant="ghost" className="px-1 text-emerald-800" disabled={pending} aria-haspopup="dialog"
                  onClick={e => preview(invoice, "items", e.currentTarget)}><ListOrdered size={17}/>مشاهده اقلام و مبالغ</Button>
                <div className="ms-auto flex items-center gap-1">
                  <Link href={"/dashboard/invoices/" + invoice.id + "/print"} className="hs-button px-2.5 text-slate-600 hover:bg-slate-100" title="نمایش و چاپ فاکتور" aria-label="نمایش و چاپ فاکتور"><Printer size={18}/></Link>
                  {editable && <Button variant="ghost" className="px-2.5 text-rose-700 hover:bg-rose-50" title="حذف پیش‌نویس" aria-label="حذف پیش‌نویس"
                    disabled={pending} onClick={() => { reset(); setConfirmId(invoice.id); }}><Trash2 size={17}/></Button>}
                </div>
              </div>
              {editable && <div className="mt-3 border-t border-slate-100 pt-4">
                {confirmId === invoice.id ? <div className="space-y-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-900">
                  <p>پیش‌نویس و همه اقلام آن حذف شوند؟</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="danger" loading={pending} onClick={() => void remove(invoice.id)}>تأیید حذف</Button>
                    <Button variant="outline" disabled={pending} onClick={reset}>انصراف</Button>
                  </div>
                </div> : <div className="flex flex-wrap gap-2">
                  <Button className="grow" disabled={pending} aria-haspopup="dialog" onClick={e => preview(invoice,"issue",e.currentTarget)}><Stamp size={17}/>پیش‌نمایش و صدور</Button>
                  <Button variant="outline" className="grow" disabled={pending} onClick={() => onEdit(invoice)}><PencilLine size={16}/>ویرایش پیش‌نویس</Button>
                </div>}
              </div>}
              {draft && fiscal?.status === "CLOSED" && <p className="mt-2 text-xs text-slate-600">سال مالی بسته است.</p>}
              {invoice.status === "ISSUED" && canWrite && (invoice.allocationCount > 0 ?
                <p className="mt-2 text-xs leading-6 text-slate-600">این فاکتور تخصیص دریافت دارد و تا اصلاح دریافت قابل ابطال نیست.</p> :
                fiscal?.status !== "OPEN" ? <p className="mt-2 text-xs text-slate-600">ابطال فقط در سال مالی باز امکان‌پذیر است.</p> :
                cancelId === invoice.id ? <CancelPreview invoice={invoice} year={fiscal} pending={pending} onConfirm={(date, reason) => void cancelInvoice(invoice,date,reason)} onClose={reset}/> :
                <Button variant="ghost" className="mt-2 px-1 text-rose-700" disabled={pending} onClick={() => { reset(); setCancelId(invoice.id); }}><CircleOff size={16}/>بررسی ابطال فاکتور</Button>)}
            </li>;
          })}
        </ul>
      </>}
      {(page > 1 || data.total > data.pageSize) && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Button variant="outline" disabled={pending || page <= 1} onClick={() => { reset(); setPage(page-1); }}>قبلی</Button>
        <span>صفحه {page.toLocaleString("fa-IR")} از {Math.max(1, Math.ceil(data.total/data.pageSize)).toLocaleString("fa-IR")}</span>
        <Button variant="outline" disabled={pending || page*data.pageSize >= data.total} onClick={() => { reset(); setPage(page+1); }}>بعدی</Button>
      </div>}
    </>}
    {selected && review && <IssuePreview key={selected.id} invoice={selected} initialStep={review.step} error={actionError} opener={opener}
      canIssue={canWrite && selected.status === "DRAFT" && isOpen(selected)}
      customer={customers.find(c => c.id === selected.customerId)} accounts={accounts} pending={pending}
      onIssue={(revenue,tax) => void issue(selected,revenue,tax)} onCancel={reset}/>}
  </section>;
}
