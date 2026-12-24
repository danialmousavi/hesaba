"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowDownLeft, ArrowUpRight, Save } from "lucide-react";
import { organizationFetch as fetch } from "@/lib/organization-fetch";
import { MoneyInput, PersianDatePicker } from "@/components/ui/fields";
import { Button, Input, Select } from "@/components/ui/primitives";
import { Drawer } from "@/components/ui/overlays";
import { labels, methods, type Account, type Draft, type Operation, type Year } from "./types";

type Props = {
  years: Year[]; accounts: Account[]; initial?: Draft; operation: Operation;
  onSaved: () => void; onCancel: () => void;
};

export function TransactionForm({ years, accounts, initial, operation, onSaved, onCancel }: Props) {
  const [type, setType] = useState(operation);
  const [yearId, setYearId] = useState(initial?.fiscalYearId ?? years[0]?.id);
  const year = years.find(y => y.id === yearId);
  const [date, setDate] = useState(initial?.date.slice(0,10) ?? "");
  const [amount, setAmount] = useState(initial?.amount ?? "");
  const [category, setCategory] = useState(initial?.categoryAccountId ?? "");
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const income = type === "INCOME";
  const categories = accounts.filter(a => a.type === (income ? "REVENUE" : "EXPENSE"));
  const settlements = accounts.filter(a => a.type === "ASSET" && !a.assignedToParty);
  function close() {
    if (!pending && (!dirty || window.confirm("تغییرات ذخیره‌نشده کنار گذاشته شود؟"))) onCancel();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !year) return;
    const data = new FormData(event.currentTarget);
    const description = String(data.get("description") ?? "").trim();
    const settlementAccountId = data.get("settlement");
    if (!/^[1-9]\d{0,19}$/.test(amount)) return setError("مبلغ باید مثبت و حداکثر ۲۰ رقم باشد.");
    if (!date || date < year.startDate || date > year.endDate) return setError("تاریخی در سال مالی انتخاب کنید.");
    if (!description) return setError("شرح را وارد کنید.");
    if (!categories.some(a => a.id === category) || !settlements.some(a => a.id === settlementAccountId))
      return setError("حساب‌های فعال و قابل استفاده را انتخاب کنید.");
    setError(""); setPending(true);
    try {
      const response = await fetch(initial ? "/api/transactions/" + initial.id : "/api/transactions", {
        method: initial ? "PATCH" : "POST", headers: { "content-type": "application/json", ...(initial ? { "x-expected-updated-at": initial.updatedAt } : {}) },
        body: JSON.stringify({ ...(initial ? {} : { fiscalYearId: year.id }), type, date, amount, description,
          categoryAccountId: category, settlementAccountId, paymentMethod: data.get("method") }),
      });
      const body = await response.json();
      if (!response.ok) return setError(body.error || "ذخیره پیش‌نویس انجام نشد.");
      onSaved();
    } catch { setError("پاسخ سرور دریافت نشد. پیش از تلاش دوباره، فهرست را بررسی کنید."); }
    finally { setPending(false); }
  }
  return <Drawer open onOpenChange={open => { if (!open) close(); }} initialFocusId="transaction-amount"
    title={(initial ? "ویرایش پیش‌نویس " : "ثبت ") + labels[type]}
    description="پیش‌نویس پس از تأیید سند در گزارش‌ها محاسبه می‌شود.">
    {!year ? <Link className="hs-button bg-emerald-50 text-emerald-900" href="/dashboard/fiscal-years">تعریف سال مالی باز ←</Link> :
      <form onSubmit={submit} onChangeCapture={() => setDirty(true)}>
        <fieldset disabled={pending} className="min-w-0 space-y-4 text-sm [&_label]:grid [&_label]:min-w-0 [&_label]:gap-2">
          <div role="group" aria-label="نوع عملیات" className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
            {(["INCOME","EXPENSE"] as const).map(value => <button key={value} type="button" aria-pressed={type === value}
              data-operation={value} onClick={() => {
                if (type !== value) { setType(value); setCategory(""); setDirty(true); setError(""); }
              }} className={"hs-button aria-pressed:shadow-sm " + (value === "INCOME" ? "aria-pressed:bg-emerald-700 aria-pressed:text-white" : "aria-pressed:bg-rose-700 aria-pressed:text-white")}>
              {value === "INCOME" ? <ArrowDownLeft size={17}/> : <ArrowUpRight size={17}/>}{labels[value]}
            </button>)}
          </div>
          <label>مبلغ {labels[type]}
            <MoneyInput id="transaction-amount" required unit="ریال" value={amount} onChange={setAmount} placeholder="۰" className="min-h-14 text-xl font-bold"/>
          </label>
          <div className="grid gap-3 min-[400px]:grid-cols-2">
            <label>سال مالی<Select disabled={!!initial} value={year.id} onChange={e => { setYearId(e.target.value); setDate(""); }}>
              {years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
            </Select></label>
            <div className="grid gap-2"><label htmlFor="transaction-date">تاریخ</label>
              <PersianDatePicker id="transaction-date" min={year.startDate} max={year.endDate} value={date} disabled={pending}
                onChange={v => { setDirty(true); setDate(v); }}/>
            </div>
          </div>
          <label>شرح<Input name="description" required maxLength={500} defaultValue={initial?.description}
            placeholder={income ? "مثلاً درآمد خدمات طراحی" : "مثلاً هزینه حمل کالا"}/></label>
          <label>حساب {labels[type]}<Select required name="category" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">انتخاب حساب {labels[type]}</option>
            {initial && category && !categories.some(a => a.id === category) && <option disabled value={category}>{initial.categoryAccount.name} (غیرفعال)</option>}
            {categories.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
          </Select></label>
          <label>حساب تسویه<Select required name="settlement" defaultValue={initial?.settlementAccountId ?? ""}>
            <option value="">انتخاب صندوق یا بانک</option>
            {initial && !settlements.some(a => a.id === initial.settlementAccountId) && <option value={initial.settlementAccountId} disabled>{initial.settlementAccount.name} (غیرقابل انتخاب)</option>}
            {settlements.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
          </Select></label>
          <label>روش {income ? "دریافت" : "پرداخت"}<Select name="method" defaultValue={initial?.paymentMethod ?? "CASH"}>
            {Object.entries(methods).map(([id,name]) => <option key={id} value={id}>{name}</option>)}
          </Select></label>
          {(!categories.length || !settlements.length) && <p className="rounded-xl bg-amber-50 p-3 leading-7 text-amber-950">
            در <Link href="/dashboard/accounts" className="font-bold underline">کدینگ حساب‌ها</Link>، حساب فعال و بدون زیرحساب برای
            {" "}{[!categories.length && labels[type], !settlements.length && "تسویه (دارایی بدون اتصال به شخص)"].filter(Boolean).join(" و ")} تعریف کنید.
          </p>}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
            <Button className="grow" type="submit" disabled={!categories.length || !settlements.length} loading={pending}>
              <Save size={17}/>{initial ? "ذخیره تغییرات" : "ذخیره پیش‌نویس"}
            </Button>
            <Button variant="outline" onClick={close}>انصراف</Button>
          </div>
        </fieldset>
      </form>}
  </Drawer>;
}
