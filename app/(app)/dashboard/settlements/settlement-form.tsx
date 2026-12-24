import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowRight, Stamp } from "lucide-react";
import { Button, Input, Select } from "@/components/ui/primitives";
import { MoneyInput, PersianDatePicker } from "@/components/ui/fields";
import { dateText, methods, Pages, positive, rial, usePage, type Invoice, type Method, type Page, type Props } from "./shared";

export type RequestData = {
  requestKey: string; fiscalYearId: string; partyId: string; amount: string; date: string;
  settlementAccountId: string; description: string | null; method: Method;
  allocations?: { invoiceId: string; amount: string }[];
};
type Sale = Invoice & { number: number; paid: string };
type FormProps = Props & {
  pending: boolean; error: string; onSend: (request: RequestData) => void; clearError: () => void; onCancel: () => void;
};
export function SettlementForm({ incoming, parties, accounts, year, pending, error, clearError, onCancel, onSend }: FormProps) {
  const [partyId,choose] = useState("");
  const [date,setDate] = useState("");
  const [accountId,setAccount] = useState("");
  const [method,setMethod] = useState<Method>("CASH");
  const [description,setDescription] = useState("");
  const [amount,setAmount] = useState("");
  const [page,setPage] = useState(1);
  const [selection,setSelection] = useState<Record<string,{invoice:Sale; amount:string}>>({});
  const [review,setReview] = useState<RequestData>();
  const [problem,setProblem] = useState("");
  const party = parties.find(p => p.id === partyId);
  const linked = party?.linked;
  const valid = linked?.isActive && !linked.hasChildren;
  const account = accounts.find(a => a.id === accountId);
  const label = incoming ? "دریافت" : "پرداخت";
  const role = incoming ? "مشتری" : "تأمین‌کننده";
  const { data,status,refresh } = usePage<Page & { invoices: Sale[] }>(incoming && partyId ? "/api/receipts/invoices?partyId=" + partyId + "&pageSize=8&page=" + page : "");
  const selected = Object.values(selection);
  const amountsValid = selected.every(row => positive(row.amount) && BigInt(row.amount) <= BigInt(row.invoice.remaining));
  const total = incoming ? amountsValid ? selected.reduce((sum,row) => sum + BigInt(row.amount),0n).toString() : "" : amount;
  function allocate(invoice: Sale, value: string) {
    setSelection(previous => {
      const next = { ...previous };
      if (value) next[invoice.id] = {invoice,amount:value}; else delete next[invoice.id];
      return next;
    });
  }
  function prepare(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); clearError(); setProblem("");
    if (!year || !date || date < year.startDate || date > year.endDate) return setProblem("تاریخی در سال مالی باز انتخاب کنید.");
    if (!account || !valid) return setProblem("حساب‌های معتبر و فعال لازم است.");
    if (!positive(total)) return setProblem("مبلغ باید مثبت و حداکثر ۲۰ رقم باشد. سهم هر فاکتور نباید بیشتر از مانده باشد.");
    if (selected.length > 100) return setProblem("حداکثر ۱۰۰ فاکتور در هر دریافت مجاز است.");
    if (selected.some(row => row.invoice.date > date)) return setProblem("تاریخ دریافت نباید قبل از تاریخ فاکتور باشد.");
    if (!crypto.randomUUID) return setProblem("برای ثبت امن، برنامه را در localhost یا با HTTPS باز کنید.");
    setReview({ requestKey: crypto.randomUUID(), fiscalYearId: year.id, partyId, date, method, amount: total,
      description: description.trim() || null, settlementAccountId: account.id,
      ...(incoming ? { allocations: selected.map(row => ({invoiceId:row.invoice.id,amount:row.amount})) } : {}),
    });
    window.scrollTo(0,0);
  }
  if (review && party && account && linked) {
    const debit = incoming ? account : linked;
    const credit = incoming ? linked : account;
    return <section className="hs-panel mx-auto max-w-2xl space-y-4 text-sm leading-7 wrap-anywhere">
      <h2 className="font-modam text-xl font-bold">پیش‌نمایش سند {label}</h2>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-teal-950 p-4 text-white">
        <div><h3 className="font-bold">{party.name}</h3><p className="text-teal-100">{dateText(date)} · {methods[method]}</p></div>
        <strong className="text-xl">{rial(total)}</strong>
      </div>
      {review.description && <p>{review.description}</p>}
      <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {[debit,credit].map((a,i) => <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
          <dt><span className={"block text-xs font-bold " + (i ? "text-violet-800" : "text-blue-800")}>{i ? "بستانکار" : "بدهکار"} · {(i === 0) === incoming ? "حساب تسویه" : incoming ? "دریافتنی" : "پرداختنی"}</span><bdi>{a.code}</bdi> · {a.name}</dt>
          <dd className="font-semibold">{rial(total)}</dd>
        </div>)}
      </dl>
      {incoming ? <ul>{selected.map(row => <li key={row.invoice.id} className="flex flex-wrap justify-between gap-2 border-b border-dashed border-slate-200 py-2">
        <span>فاکتور شماره {row.invoice.number.toLocaleString("fa-IR")}</span><strong>{rial(row.amount)}</strong>
      </li>)}</ul> : <p className="rounded-xl bg-amber-50 p-3 text-amber-950">مانده بدهی کنترل نمی‌شود. مبلغ اضافه می‌تواند پیش‌پرداخت باشد. پس از ثبت، پرداخت را از فهرست به خرید تخصیص دهید.</p>}
      <p>با تأیید، سند حسابداری ثبت نهایی می‌شود.</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button loading={pending} disabled={!!error} onClick={() => onSend(review)}><Stamp size={16}/>تأیید و ثبت {label}</Button>
        <Button variant="outline" disabled={pending} onClick={() => {
          if (error && incoming) { setSelection({}); refresh(); }
          clearError(); setReview(undefined);
        }}>بازگشت به فرم</Button>
      </div>
    </section>;
  }
  const cancel = () => {
    if (!(partyId || accountId || date || amount || description) || window.confirm("اطلاعات ذخیره‌نشده کنار گذاشته شود؟")) onCancel();
  };
  return <form onSubmit={prepare} className="space-y-4 text-sm">
    <Button variant="ghost" className="px-1" onClick={cancel}><ArrowRight size={17}/>بازگشت به سوابق</Button>
    <div className={"grid items-start gap-4 " + (incoming ? "@[52rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "mx-auto max-w-2xl")}>
      <section className="hs-panel grid min-w-0 gap-4 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-modam text-lg font-bold">اطلاعات {label}</h2>
          {year && <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs">سال مالی {year.name}</span>}
        </div>
        {!year && <Link className="font-semibold text-amber-900 underline" href="/dashboard/fiscal-years">تعریف سال مالی باز</Link>}
        <label>{role}<Select id="settlement-party" required value={partyId} onChange={e => {
          if (selected.length && !window.confirm("با تغییر مشتری، مبالغ انتخاب‌شده پاک می‌شوند. ادامه می‌دهید؟")) return;
          choose(e.target.value); setSelection({}); setPage(1); setProblem("");
        }}><option value="">انتخاب {role}</option>{parties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></label>
        {party && valid && <p className="text-xs text-emerald-800">حساب {incoming ? "دریافتنی" : "پرداختنی"} · {linked.code} · {linked.name}</p>}
        {(!parties.length || (party && !valid)) && <Link className="text-amber-900 underline" href="/dashboard/parties">تعریف {role} و اتصال حساب فعال بدون زیرحساب در دفتر اشخاص</Link>}
        <div className="grid gap-2"><label htmlFor="settlement-date">تاریخ {label}</label>
          <PersianDatePicker id="settlement-date" placeholder="انتخاب تاریخ شمسی" value={date} onChange={setDate} min={year?.startDate} max={year?.endDate}/>
        </div>
        {!incoming && <label>مبلغ پرداخت<MoneyInput id="settlement-amount" required unit="ریال" value={amount} onChange={setAmount} placeholder="۰"/></label>}
        <label>حساب تسویه<Select id="settlement-account" required value={accountId} onChange={e => setAccount(e.target.value)}>
          <option value="">انتخاب صندوق یا بانک</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
        </Select></label>
        {!accounts.length && <Link className="text-amber-900 underline" href="/dashboard/accounts">تعریف حساب دارایی بدون زیرحساب و اتصال شخص</Link>}
        <label>روش {label}<Select value={method} onChange={e => setMethod(e.target.value as Method)}>
          {Object.entries(methods).map(([v,name]) => <option key={v} value={v}>{name}</option>)}
        </Select></label>
        <label>شرح (اختیاری)<Input value={description} onChange={e => setDescription(e.target.value)} maxLength={500}/></label>
      </section>
      {incoming && <section className="hs-panel min-w-0 space-y-4">
        <h2 className="font-modam text-lg font-bold">تخصیص به فاکتورهای فروش</h2>
        <p className="text-xs leading-6 text-slate-600">{partyId ? "برای هر فاکتور مبلغ دلخواه یا کل مانده را انتخاب کنید. انتخاب‌ها بین صفحات حفظ می‌شوند." : "برای دیدن فاکتورها ابتدا مشتری را انتخاب کنید."}</p>
        {status}
        {data && <>
          {!data.total && <p>فاکتور صادرشده‌ای برای این مشتری پیدا نشد.</p>}
          <ul className="space-y-3">{data.invoices.map(invoice => {
            const value = selection[invoice.id]?.amount ?? "";
            return <li key={invoice.id} className="space-y-3 rounded-2xl border border-slate-200 p-3 wrap-anywhere">
              <div className="flex flex-wrap justify-between gap-2"><strong>فاکتور شماره {invoice.number.toLocaleString("fa-IR")}</strong><span>{dateText(invoice.date)}</span></div>
              <p className="text-xs leading-6 text-slate-600">مبلغ {rial(invoice.total)} · دریافت قبلی {rial(invoice.paid)}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-800">
                <strong>{invoice.remaining === "0" ? "تسویه‌شده" : "مانده " + rial(invoice.remaining)}</strong>
                {invoice.remaining !== "0" && <Button variant="outline" onClick={() => allocate(invoice,invoice.remaining)}>کل مانده</Button>}
              </div>
              {invoice.remaining !== "0" && <MoneyInput aria-label={"مبلغ دریافت فاکتور " + invoice.number} placeholder="مبلغ دریافت" unit="ریال" value={value} onChange={v => allocate(invoice,v)}/>}
              {value && (!positive(value) || BigInt(value)>BigInt(invoice.remaining)) && <p role="alert" className="text-red-700">مبلغ باید مثبت و حداکثر برابر مانده باشد.</p>}
            </li>;
          })}</ul>
          <Pages data={data} change={setPage}/>
        </>}
      </section>}
    </div>
    <div className={"hs-panel space-y-3 " + (!incoming ? "mx-auto max-w-2xl" : "")}>
      {problem && <p role="alert" className="text-red-700">{problem}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div aria-live="polite" className="min-w-0"><span className="text-xs text-slate-600">{incoming ? selected.length.toLocaleString("fa-IR") + " فاکتور انتخاب شده" : "مبلغ پرداخت"}</span>
          <p className="mt-1 text-xl font-bold wrap-anywhere text-teal-900">{total && total.length <= 20 ? rial(total) : "—"}</p></div>
        <Button type="submit" disabled={!year || !valid || !account || !amountsValid}>پیش‌نمایش {label}</Button>
      </div>
    </div>
  </form>;
}
