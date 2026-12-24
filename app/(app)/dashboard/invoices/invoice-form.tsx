"use client";

import { useRef, useState, type FormEvent } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { Button, Input, Select } from "@/components/ui/primitives";
import { MoneyInput, PersianDatePicker } from "@/components/ui/fields";
import { organizationFetch as fetch } from "@/lib/organization-fetch";
import { calculateInvoice, calculateInvoiceLine, type InvoiceLineInput } from "@/lib/invoice-calculation";
import type { DebitAccount, Invoice, Product, Year } from "./types";

type Line = InvoiceLineInput & { key: number; id?: string; productId: string; productName?: string; debitAccountId: string };
const blank = (key: number): Line => ({ key, productId: "", quantity: "1", unitPrice: "", discountAmount: "0", taxAmount: "0", debitAccountId: "" });
const normalize = (value: string) => value.trim().replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/٫/g, ".");
const money = (value?: string) => value ? BigInt(value).toLocaleString("fa-IR") : "—";
const amounts = [["unitPrice","قیمت واحد"],["discountAmount","تخفیف"],["taxAmount","مالیات"]] as const;
const unknownResult = "نتیجه ذخیره نامشخص است. پیش از تلاش دوباره فهرست را بررسی کنید.";

type Props = {
  years: Year[]; parties: { id: string; name: string }[]; products: Product[];
  debitAccounts?: DebitAccount[]; initial?: Invoice;
  onCreated: () => void; onCancel: () => void; onDirty: () => void; onPendingChange: (value: boolean) => void;
};

export function InvoiceForm({ years, parties, products, debitAccounts, initial, onCreated, onCancel, onDirty, onPendingChange }: Props) {
  const purchase = !!debitAccounts;
  const [yearId, setYearId] = useState(years[0].id);
  const year = years.find(y => y.id === yearId) ?? years[0];
  const [date, setDate] = useState(initial?.date ?? "");
  const [lines, setLines] = useState<Line[]>(() => initial?.lines.map((l,key) => ({ ...l, key, debitAccountId: "" })) ?? [blank(0)]);
  const next = useRef(lines.length);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const accountOptions = debitAccounts?.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>);
  let preview: ReturnType<typeof calculateInvoice> | undefined;
  try { preview = calculateInvoice(lines); } catch { /* Each incomplete row is marked below. */ }
  const taxed = purchase && lines.some(l => /[1-9]/.test(l.taxAmount));
  function update(key: number, patch: Partial<Line>) {
    setLines(rows => rows.map(row => row.key === key ? { ...row, ...patch } : row));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const partyId = data.get("party");
    if (!date || date < year.startDate || date > year.endDate) return setError("تاریخی در سال مالی انتخاب کنید.");
    if (!parties.some(p => p.id === partyId) || lines.some(l => !products.some(p => p.id === l.productId)))
      return setError("شخص یا کالای غیرفعال را جایگزین کنید.");
    if (!preview) return setError("تعداد و مبالغ ردیف‌ها و سقف ۲۰ رقم برای مبالغ را بررسی کنید.");
    if (purchase && preview.totals.total === "0") return setError("مبلغ خرید باید مثبت باشد.");
    const payload = {
      ...(initial ? { revision: initial.revision } : { fiscalYearId: year.id }),
      ...(purchase ? { supplierId: partyId, supplierReference: data.get("reference"), taxAccountId: taxed ? data.get("taxAccount") : null } : { customerId: partyId }),
      date, description: data.get("description"),
      lines: lines.map(({ id, productId, quantity, unitPrice, discountAmount, taxAmount, debitAccountId }) => ({
        ...(initial && id ? { id } : {}), productId, quantity, unitPrice, discountAmount, taxAmount,
        ...(purchase ? { debitAccountId } : {}),
      })),
    };
    setError(""); setPending(true); onPendingChange(true);
    try {
      const response = await fetch(initial ? "/api/invoices/" + initial.id : purchase ? "/api/purchase-invoices" : "/api/invoices", {
        method: initial ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (response.ok) onCreated();
      else setError(initial && response.status === 409 ? "فاکتور تغییر کرده است. تغییرات ذخیره نشد. از فهرست، نسخه جدید را باز کنید." :
        response.status >= 500 ? unknownResult : body.error || "خطا در ذخیره فاکتور");
    } catch { setError(unknownResult); }
    finally { setPending(false); onPendingChange(false); }
  }

  return <form onSubmit={submit} onChangeCapture={onDirty}>
    <fieldset disabled={pending} className="min-w-0 space-y-4 text-sm [&_label]:grid [&_label]:min-w-0 [&_label]:gap-2">
      <section className="hs-panel grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label>{purchase ? "تأمین‌کننده" : "مشتری"}
          <Select id="invoice-party" name="party" required defaultValue={initial?.customerId ?? ""}>
            <option value="">انتخاب کنید</option>
            {initial && !parties.some(p => p.id === initial.customerId) && <option disabled value={initial.customerId}>{initial.customerName} (غیرفعال)</option>}
            {parties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </label>
        <label>سال مالی<Select value={year.id} onChange={e => { setYearId(e.target.value); setDate(""); }}>
          {years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
        </Select></label>
        <div className="grid gap-2"><label htmlFor="invoice-date">تاریخ فاکتور</label>
          <PersianDatePicker id="invoice-date" value={date} min={year.startDate} max={year.endDate} disabled={pending}
            onChange={v => { onDirty(); setDate(v); }} />
        </div>
        {purchase && <label>شماره فاکتور تأمین‌کننده<Input id="invoice-reference" name="reference" required maxLength={100} /></label>}
        <label className={purchase ? "lg:col-span-2" : "sm:col-span-full"}>شرح (اختیاری)
          <Input name="description" defaultValue={initial?.description ?? ""} maxLength={500} />
        </label>
      </section>
      <section className="hs-panel space-y-4">
        <h2 className="font-modam text-lg font-bold">اقلام فاکتور · {lines.length.toLocaleString("fa-IR")} ردیف</h2>
        {lines.map((line,i) => {
          const product = products.find(p => p.id === line.productId);
          let amount = preview?.lines[i];
          if (!amount) try { amount = calculateInvoiceLine(line); } catch { /* Still editing */ }
          return <div key={line.key} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-slate-200 font-bold">{(i+1).toLocaleString("fa-IR")}</span>
              <Select className="min-w-0 flex-1" aria-label={"کالا یا خدمت ردیف " + (i+1)} required value={line.productId}
                onChange={e => {
                  const productId = e.target.value;
                  update(line.key, { productId, id: undefined, unitPrice: products.find(p => p.id === productId)?.price ?? "" });
                }}>
                <option value="">انتخاب کالا یا خدمت</option>
                {line.productId && !product && <option disabled value={line.productId}>{line.productName} (غیرفعال)</option>}
                {products.map(p => <option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}
              </Select>
              <Button variant="ghost" disabled={lines.length === 1} aria-label={"حذف ردیف " + (i+1)}
                onClick={() => { onDirty(); setLines(lines.filter(l => l.key !== line.key)); }}><Trash2 size={17} className="text-red-700" /></Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label>تعداد {product?.unit}<Input dir="ltr" required inputMode="decimal" maxLength={19} value={line.quantity} onChange={e => update(line.key, { quantity: normalize(e.target.value) })} /></label>
              {amounts.map(([field,label]) => <label key={field}>{label}
                <MoneyInput id={field + "-" + i} unit="ریال" required value={line[field]} onChange={value => update(line.key, { [field]: value })} />
              </label>)}
            </div>
            {purchase && <label>حساب بدهکار خرید<Select required value={line.debitAccountId} onChange={e => update(line.key, { debitAccountId: e.target.value })}>
              <option value="">انتخاب هزینه یا دارایی</option>{accountOptions}
            </Select></label>}
            {amount ? <p className="text-end font-semibold text-emerald-800">جمع ردیف ‌ {money(amount.total)} ریال</p> :
              product && <p className="text-xs leading-6 text-amber-900">قیمت را وارد کنید. تعداد باید مثبت و حداکثر سه رقم اعشار باشد. تخفیف نمی‌تواند بیشتر از مبلغ ردیف باشد.</p>}
          </div>;
        })}
        <Button variant="outline" disabled={lines.length >= 100} onClick={() => { onDirty(); setLines([...lines, blank(next.current++)]); }}><Plus size={16}/>افزودن ردیف</Button>
        {taxed && <label>حساب مالیات خرید<Select name="taxAccount" required><option value="">انتخاب حساب مالیات</option>{accountOptions}</Select></label>}
      </section>
      <section className="hs-panel grid gap-5 md:grid-cols-2">
        <div className="grid gap-3 rounded-2xl bg-slate-900 p-5 text-white" aria-live="polite">
          {([["subtotal","جمع اقلام"],["discountAmount","تخفیف"],["taxAmount","مالیات"],["total","مبلغ نهایی"]] as const).map(([field,label]) =>
            <div key={field} className={"flex flex-wrap justify-between gap-2 " + (field === "total" ? "border-t border-slate-600 pt-3 text-lg font-bold text-emerald-200" : "")}>
              <span>{label}</span><span className="break-all">{money(preview?.totals[field])} ریال</span>
            </div>)}
        </div>
        <div className="grid content-center gap-4">
          <p className="leading-7 text-slate-600">{purchase ? "پیش‌نویس خرید پس از ذخیره قابل ویرایش یا حذف نیست. برای ثبت سند، پیش‌نمایش را در فهرست تأیید کنید." : "پس از ذخیره، پیش‌نویس را در فهرست بررسی و صادر کنید."}</p>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2"><Button type="submit" loading={pending}><Save size={17}/>ذخیره پیش‌نویس</Button><Button variant="outline" onClick={onCancel}>انصراف</Button></div>
        </div>
      </section>
    </fieldset>
  </form>;
}
