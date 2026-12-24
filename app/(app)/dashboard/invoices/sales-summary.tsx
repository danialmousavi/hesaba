import { CalendarDays, CheckCheck, CircleOff, FilePenLine, ReceiptText } from "lucide-react";
import type { Invoice } from "./types";

export const money = (value: string) => BigInt(value).toLocaleString("fa-IR");
const dates = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "UTC" });
export const invoiceDate = (date: string) => dates.format(new Date(date + "T00:00:00Z"));

const states = {
  DRAFT: { title: "پیش‌نویس", icon: FilePenLine, color: "bg-amber-50 text-amber-900 ring-amber-200" },
  ISSUED: { title: "صادرشده", icon: CheckCheck, color: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  CANCELLED: { title: "باطل‌شده", icon: CircleOff, color: "bg-rose-50 text-rose-800 ring-rose-200" },
};

export function SalesSummary({ invoice, year }: { invoice: Invoice; year?: string }) {
  const { title, icon: Icon, color } = states[invoice.status];
  return <div className="flex items-start gap-3">
    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-800">
      <ReceiptText size={23} strokeWidth={1.7}/>
    </span>
    <div className="min-w-0 flex-1">
      <h3 className="font-modam text-lg font-bold leading-7 wrap-anywhere">{invoice.customerName}</h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1"><CalendarDays size={13}/>{invoiceDate(invoice.date)}</span>
        {invoice.number !== null && <span>· شماره {invoice.number.toLocaleString("fa-IR")}</span>}
        {year && <span className="wrap-anywhere">· {year}</span>}
      </p>
    </div>
    <span className={"inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium ring-1 ring-inset " + color}>
      <Icon size={14}/>{title}
    </span>
  </div>;
}

export function InvoiceItems({ invoice }: { invoice: Invoice }) {
  return <div className="space-y-4">
    <div className="flex items-center justify-between text-xs text-slate-600">
      <h3 className="text-sm font-bold text-ink">اقلام فاکتور · {invoice.lines.length.toLocaleString("fa-IR")} ردیف</h3>
      مبالغ به ریال
    </div>
    <div className="overflow-hidden rounded-2xl border border-slate-200">
      <div aria-hidden className="hidden grid-cols-[2fr_1fr_1fr_1fr_1fr_1.2fr] gap-3 bg-slate-100 px-4 py-3 text-xs font-semibold text-slate-600 md:grid">
        <span>کالا یا خدمت</span><span>تعداد</span><span>قیمت واحد</span><span>تخفیف</span><span>مالیات</span><span>جمع ردیف</span>
      </div>
      <ol className="divide-y divide-slate-100">
        {invoice.lines.map((line,i) => <li key={line.id} className="grid grid-cols-2 items-center gap-3 p-4 text-sm wrap-anywhere md:grid-cols-[2fr_1fr_1fr_1fr_1fr_1.2fr]">
          <div className="col-span-full flex items-center gap-2 md:col-span-1">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs text-slate-600">{(i+1).toLocaleString("fa-IR")}</span>
            <div><p className="font-semibold">{line.productName}</p><bdi className="text-xs text-slate-500">{line.productCode}</bdi></div>
          </div>
          <div><span className="block text-xs text-slate-500 md:sr-only">تعداد</span>
            <bdi>{line.quantity.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "").replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]).replace(".", "٫")}</bdi> {line.unit}
          </div>
          {([["unitPrice","قیمت واحد"],["discountAmount","تخفیف"],["taxAmount","مالیات"]] as const).map(([field,label]) =>
            <div key={field}><span className="block text-xs text-slate-500 md:sr-only">{label}</span>{money(line[field])}</div>)}
          <div className="col-span-full flex justify-between border-t border-dashed border-slate-200 pt-2 font-bold text-teal-800 md:col-span-1 md:block md:border-0 md:pt-0">
            <span className="md:sr-only">جمع ردیف</span>{money(line.amounts.total)}
          </div>
        </li>)}
      </ol>
    </div>
    <div className={invoice.description ? "grid items-start gap-4 sm:grid-cols-2" : ""}>
      {invoice.description && <p className="text-sm leading-7 wrap-anywhere whitespace-pre-line text-slate-600"><strong className="block text-ink">شرح فاکتور</strong>{invoice.description}</p>}
      <dl className={"grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm " + (invoice.description ? "sm:col-start-2" : "md:grid-cols-4 md:divide-x md:divide-slate-200")}>
        {([["subtotal","جمع اقلام"],["discountAmount","کسر تخفیف"],["taxableAmount","پس از تخفیف"],["taxAmount","مالیات"]] as const).map(([key,label]) =>
          <div key={key} className={"flex flex-wrap justify-between gap-1 " + (invoice.description ? "" : "md:flex-col md:px-3")}><dt className="text-slate-600">{label}</dt>
            <dd className="font-semibold wrap-anywhere">{money(invoice.totals[key])}</dd></div>)}
      </dl>
    </div>
  </div>;
}
