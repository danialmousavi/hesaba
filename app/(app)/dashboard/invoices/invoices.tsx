"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, FilePlus2, FileText, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/primitives";
import { focusTarget, useWorkspaceCommand } from "../commands";
import { InvoiceForm } from "./invoice-form";
import { InvoiceList } from "./invoice-list";
import { PurchaseList } from "../purchase-invoices/purchase-list";
import type { Customer, DebitAccount, Invoice, IssueAccount, Product, Year } from "./types";

type Props = { organization: string; years: Year[]; products: Product[]; canWrite: boolean } & (
  | { purchase: true; suppliers: { id: string; name: string }[]; accounts: DebitAccount[] }
  | { purchase?: false; customers: Customer[]; accounts: IssueAccount[] }
);

export function Invoices(props: Props) {
  const { organization, years, products, canWrite } = props;
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<"new" | Invoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const editing = editor && editor !== "new" ? editor : undefined;
  const openYears = years.filter(year => year.status === "OPEN" && (!editing || year.id === editing.fiscalYearId));
  const parties = props.purchase ? props.suppliers : props.customers;
  const label = props.purchase ? "خرید" : "فروش";
  const Icon = props.purchase ? ShoppingCart : FileText;
  const refresh = () => setRevision(value => value + 1);

  function switchEditor(next: typeof editor) {
    if (saving || (next && !canWrite)) return;
    if (next !== editor && dirty && !window.confirm("تغییرات ذخیره‌نشده کنار گذاشته شود؟")) return;
    if (next !== editor) setDirty(false);
    setEditor(next);
    requestAnimationFrame(() => focusTarget(next ? "invoice-form-heading" : "invoice-list-heading"));
  }
  useWorkspaceCommand(props.purchase ? "/dashboard/purchase-invoices" : "/dashboard/invoices", () => switchEditor("new"));

  return <section className="space-y-5 pb-20">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${props.purchase ? "bg-violet-100 text-violet-800" : "bg-emerald-100 text-emerald-800"}`}><Icon /></span>
        <div className="min-w-0">
          <p className="mb-1 truncate text-xs text-slate-600">{organization}</p>
          <h1 className="font-modam text-2xl font-bold" tabIndex={-1} id={editor ? "invoice-form-heading" : "invoice-list-heading"}>
            {editing ? "ویرایش پیش‌نویس فروش" : editor ? "فاکتور " + label + " جدید" : "فاکتورهای " + label}
          </h1>
        </div>
      </div>
      {editor ? <Button variant="outline" disabled={saving} onClick={() => switchEditor(null)}><ArrowRight size={17} />بازگشت به فهرست</Button> :
        canWrite && <Button onClick={() => switchEditor("new")}><FilePlus2 size={18} />فاکتور {label} جدید</Button>}
    </div>
    {!canWrite && <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">نقش مشاهده‌گر اجازه ثبت فاکتور ندارد.</p>}
    {editor ? (
      !openYears.length || !parties.length || !products.length || (props.purchase && !props.accounts.length) ?
        <div className="hs-panel space-y-3 text-sm leading-7">
          <h2 className="font-modam text-lg font-bold">برای ثبت فاکتور، این موارد را تکمیل کنید</h2>
          {[
            !openYears.length && ["/dashboard/fiscal-years", "تعریف سال مالی باز"],
            !parties.length && ["/dashboard/parties", props.purchase ? "تعریف تأمین‌کننده فعال" : "تعریف مشتری فعال"],
            !products.length && ["/dashboard/products", "تعریف کالا یا خدمت فعال"],
            props.purchase && !props.accounts.length && ["/dashboard/accounts", "تعریف حساب هزینه یا دارایی فعال بدون زیرحساب و اتصال شخص"],
          ].map(item => item && <Link key={item[0]} href={item[0]} className="block rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-900">{item[1]} ←</Link>)}
        </div> :
        <InvoiceForm key={editing?.id ?? "new"} years={openYears} parties={parties} products={products}
          debitAccounts={props.purchase ? props.accounts : undefined} initial={editing}
          onDirty={() => setDirty(true)} onPendingChange={setSaving} onCancel={() => switchEditor(null)}
          onCreated={() => {
            setDirty(false); setEditor(null); refresh();
            toast.success(editing ? "پیش‌نویس به‌روز شد." : "پیش‌نویس " + label + " ذخیره شد.", { id: props.purchase ? "purchase-draft" : "sales-draft" });
          }} />
    ) : props.purchase ? <PurchaseList years={years} canWrite={canWrite} /> :
      <InvoiceList years={years} customers={props.customers} accounts={props.accounts} canWrite={canWrite}
        revision={revision} onChanged={refresh} onEdit={switchEditor} />}
  </section>;
}
