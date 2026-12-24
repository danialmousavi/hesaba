"use client";

import { useRef, useState, type RefObject } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, CircleAlert, Landmark, ListOrdered, Printer, Stamp, X } from "lucide-react";
import { Button, Select } from "@/components/ui/primitives";
import { InvoiceItems, money, SalesSummary } from "./sales-summary";
import type { Customer, Invoice, IssueAccount } from "./types";

export type ReviewStep = "items" | "issue";

type Props = {
  invoice: Invoice; customer?: Customer; accounts: IssueAccount[]; pending: boolean;
  canIssue: boolean; initialStep: ReviewStep; error: string; opener: RefObject<HTMLButtonElement | null>;
  onIssue: (revenueAccountId: string, taxAccountId: string | null) => void; onCancel: () => void;
};

export function IssuePreview({ invoice, customer, accounts, pending, canIssue, initialStep, error, opener, onIssue, onCancel }: Props) {
  const [step, setStep] = useState(initialStep);
  const [revenueId, setRevenueId] = useState("");
  const [taxId, setTaxId] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const receivable = customer?.receivable;
  const validCustomer = !!receivable?.isActive && !receivable.hasChildren;
  const revenues = accounts.filter(a => a.type === "REVENUE");
  const taxes = accounts.filter(a => a.type === "LIABILITY");
  const { total, taxableAmount, taxAmount } = invoice.totals;
  const taxRequired = BigInt(taxAmount) > 0n;
  const positive = BigInt(total) > 0n;
  const ready = canIssue && validCustomer && positive && !!revenueId && (!taxRequired || !!taxId);
  const issuing = canIssue && step === "issue";
  function switchStep(next: ReviewStep) {
    setStep(next);
    body.current?.scrollTo(0,0);
    body.current?.focus();
  }
  const entries = [
    { label: "دریافتنی مشتری", debit: true, account: receivable, amount: total },
    ...(BigInt(taxableAmount) > 0n ? [{ label: "درآمد فروش", debit: false, account: revenues.find(a => a.id === revenueId), amount: taxableAmount }] : []),
    ...(taxRequired ? [{ label: "مالیات فروش", debit: false, account: taxes.find(a => a.id === taxId), amount: taxAmount }] : []),
  ];

  return <Dialog.Root open onOpenChange={open => { if (!open && !pending) onCancel(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[60] bg-slate-950/45 backdrop-blur-[3px]"/>
      <Dialog.Content dir="rtl" onCloseAutoFocus={e => { e.preventDefault(); opener.current?.focus(); }}
        className="fixed inset-0 z-[61] m-auto flex h-dvh w-full max-w-4xl flex-col overflow-hidden bg-white text-ink shadow-2xl sm:h-fit sm:max-h-[92dvh] sm:w-[94vw] sm:rounded-3xl">
        <header className="shrink-0 border-b border-slate-200 px-4 pt-3 sm:px-6 sm:pt-5">
          <div className="flex items-center justify-between gap-2 pb-2">
            <Dialog.Title className="font-modam text-xl font-bold">{canIssue ? "بررسی و صدور فاکتور" : "جزئیات فاکتور فروش"}</Dialog.Title>
            <Dialog.Close asChild><Button disabled={pending} variant="ghost" className="px-3" aria-label="بستن"><X size={19}/></Button></Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">اقلام و مبالغ فاکتور {invoice.customerName}</Dialog.Description>
          {canIssue && <div role="group" aria-label="بخش پیش‌نمایش" className="flex gap-5">
            {([["items","اقلام و مبالغ",ListOrdered],["issue","سند و صدور",Landmark]] as const).map(([id,label,Icon]) =>
              <button key={id} type="button" disabled={pending} aria-pressed={step === id} onClick={() => switchStep(id)}
                className="flex min-h-11 items-center gap-2 border-b-2 border-transparent text-sm font-bold text-slate-500 aria-pressed:border-emerald-700 aria-pressed:text-emerald-800">
                <Icon size={17}/>{label}
              </button>)}
          </div>}
        </header>
        <div ref={body} tabIndex={-1} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 outline-none sm:flex-auto sm:p-6">
          <SalesSummary invoice={invoice}/>
          {!issuing ? <InvoiceItems invoice={invoice}/> : <>
            <div className="rounded-2xl bg-teal-50 p-4 text-sm leading-7 text-teal-950">
              <h3 className="font-bold">پیش‌نمایش سند فروش نسیه</h3>
              با صدور فاکتور، مبلغ به حساب دریافتنی مشتری می‌رود. دریافت وجه را جداگانه ثبت کنید.
            </div>
            {(!validCustomer || !positive || !revenues.length || (taxRequired && !taxes.length)) &&
              <div role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm leading-7 text-amber-950">
                <CircleAlert className="mt-1 shrink-0" size={18}/><div>
                  {!validCustomer && <p>در <Link className="font-bold underline" href="/dashboard/parties">دفتر اشخاص</Link> حساب دریافتنی فعال و بدون زیرحساب به مشتری وصل کنید.</p>}
                  {!positive && <p>برای صدور، مبلغ فاکتور باید بیشتر از صفر باشد.</p>}
                  {(!revenues.length || (taxRequired && !taxes.length)) && <p>حساب {!revenues.length ? "درآمد" : "بدهی مالیات"} را در <Link className="font-bold underline" href="/dashboard/accounts">کدینگ حساب‌ها</Link> تعریف یا فعال کنید.</p>}
                </div>
              </div>}
            <div className={"grid gap-3 text-sm font-semibold " + (taxRequired ? "sm:grid-cols-2" : "")}>
              <label className="grid min-w-0 gap-2">حساب درآمد
                <Select id="sales-revenue" disabled={pending || !revenues.length} value={revenueId} onChange={e => setRevenueId(e.target.value)}>
                  <option value="">انتخاب حساب درآمد</option>
                  {revenues.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
                </Select>
              </label>
              {taxRequired && <label className="grid min-w-0 gap-2">حساب بدهی مالیات
                <Select id="sales-tax" disabled={pending || !taxes.length} value={taxId} onChange={e => setTaxId(e.target.value)}>
                  <option value="">انتخاب حساب مالیات</option>
                  {taxes.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
                </Select>
              </label>}
            </div>
            <section aria-label="ردیف‌های سند" aria-live="polite" className="divide-y divide-slate-100 rounded-2xl border border-slate-200 text-sm">
              {entries.map(row => <div key={row.label} className="flex flex-wrap items-center justify-between gap-2 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={"shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold " + (row.debit ? "bg-blue-50 text-blue-800" : "bg-violet-50 text-violet-800")}>{row.debit ? "بدهکار" : "بستانکار"}</span>
                  <div className="wrap-anywhere"><p className="text-xs text-slate-500">{row.label}</p>
                    <p className="mt-1 font-semibold">{row.account ? <><bdi>{row.account.code}</bdi> · {row.account.name}</> : "انتخاب نشده"}</p>
                  </div>
                </div>
                <span className="ms-auto font-bold wrap-anywhere">{money(row.amount)} ریال</span>
              </div>)}
            </section>
          </>}
        </div>
        <footer className="shrink-0 border-t border-slate-200 bg-slate-50 p-4 sm:px-6">
          {error && <p role="alert" className="mb-2 text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-2 sm:block"><p className="text-xs text-slate-600">مبلغ نهایی</p>
              <strong className="text-xl wrap-anywhere text-teal-900">{money(total)} <small className="text-xs">ریال</small></strong></div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {issuing ? <>
                <Button variant="outline" disabled={pending} onClick={onCancel}>انصراف</Button>
                <Button className="flex-1" loading={pending} disabled={!ready} onClick={() => onIssue(revenueId, taxRequired ? taxId : null)}>
                  <Stamp size={17}/>تأیید و صدور فاکتور
                </Button>
              </> : <>
                <Link className="hs-button border border-slate-300 bg-white" href={"/dashboard/invoices/" + invoice.id + "/print"}><Printer size={16}/>چاپ</Link>
                {canIssue && <Button className="flex-1" onClick={() => switchStep("issue")}>بررسی سند فروش<ArrowLeft size={17}/></Button>}
              </>}
            </div>
          </div>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
