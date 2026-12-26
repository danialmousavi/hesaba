"use client";

import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui/primitives";
import { PersianDatePicker } from "@/components/ui/fields";
import { entryMoney, normalizeEntry } from "@/lib/assistant-entry";
import { productRequest } from "@/lib/assistant-operations";
import Link from "next/link";

export type EntryField = {
  name:string; label:string; required:boolean;
  options?: {value:string; label:string; description?:string; remaining?:string}[];
};

export const amountField = (name:string) => ["amount","salePrice","purchasePrice","unitPrice","discountAmount","taxAmount"].includes(name);
export function displayValue(field:EntryField, value:string) {
  if (!value) return "وارد نشده";
  const option = field.options?.find(item=>item.value===value);
  if (field.options) return option ? [option.label,option.description].filter(Boolean).join(" · ") : "انتخاب دوباره";
  if (amountField(field.name)) return BigInt(value).toLocaleString("fa-IR")+" ریال";
  if (["date","startDate","endDate"].includes(field.name)) return new Intl.DateTimeFormat("fa-IR",{dateStyle:"long",timeZone:"UTC"}).format(new Date(value));
  return value;
}

export function EntryQuestion({field,initial,choose,back}:{
  field: EntryField; initial:string; choose:(value:string,quantity?:string)=>void; back?:()=>void;
}) {
  const {name,options,label}=field;
  const [text,setText]=useState(initial);
  const [error,setError]=useState("");
  const monetary=amountField(name);
  const [unit,setUnit]=useState<"ریال"|"تومان"|undefined>(monetary && /^\d+$/.test(initial) ? "ریال" : undefined);
  const requested=name==="productId" ? productRequest(text) : null;
  const normalized=normalizeEntry(requested?.query??text).toLowerCase();
  const matches=options?.filter(item=>normalizeEntry(item.label+" "+(item.description??"")).toLowerCase().includes(normalized));
  const amount=monetary ? entryMoney(text,unit) : null;
  const explicitUnit=monetary && /تومان|تومن|ریال/.test(text);
  function answer(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(options) {
      if(matches?.length===1) choose(matches[0].value,requested?.quantity);
      else setError(matches?.length ? "یکی از گزینه‌ها را انتخاب کنید." : "موردی پیدا نشد. نام یا کد را بررسی کنید.");
      return;
    }
    if(monetary) {
      if(!amount || (name==="amount" && amount.rial==="0")) { setError("مبلغ معتبر تا ۲۰ رقم وارد کنید."); return; }
      if(amount.needsUnit) { setError("واحد مبلغ را مشخص کنید."); return; }
      choose(amount.rial);
    } else if(text.trim()) choose(text.trim());
  }
  const link=name==="membershipId"?"/dashboard/organization":name==="fiscalYearId"?"/dashboard/fiscal-years":name==="partyId"?"/dashboard/parties":name==="allocations"?"/dashboard/invoices":name==="productId"?"/dashboard/products":"/dashboard/accounts";
  return <form className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4" onSubmit={answer}>
    <p className="font-bold text-emerald-950">{options ? label+" را انتخاب کنید" : monetary ? label.replace(/\s*\(.*\)/,"")+" چقدر است؟" : label+" را وارد کنید"}</p>
    {["date","startDate","endDate"].includes(name) ? <div className="flex items-center gap-2">
      {["امروز","دیروز"].map((item,i)=><Button key={item} variant="outline" onClick={()=>choose(new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(new Date(Date.now()-i*86400000)))}>{item}</Button>)}
      <PersianDatePicker id="entry-date" value={initial} onChange={v=>{if(v)choose(v);}} placeholder="تاریخ دیگر"/>
    </div> : options && !options.length ? <p className="leading-7 text-amber-900">
      {name==="partyId"?"شخص واجد شرایط پیدا نشد.":name==="allocations"?"برای این مشتری فاکتور صادرشده با ماندهٔ باز وجود ندارد.":"گزینهٔ مجازی برای این مرحله وجود ندارد."}
      {" "}<Link href={link} className="font-bold underline">بررسی در صفحهٔ مربوط</Link>
    </p> : <>
      {(!options || options.length>4 || name==="partyId" || name==="productId" || name==="membershipId" || normalized) && <div className="flex items-center gap-2">
        <Input aria-label={label} type={name==="email"?"email":"text"} autoComplete="off" value={text}
          placeholder={name==="productId"?"نام یا تعداد و کالا، مثل دو عدد لپ‌تاپ":options?"نام یا کد را بنویسید":monetary?"مثلاً ۲ میلیون تومان":label}
          maxLength={name==="code"||name==="unit"?50:name==="phone"?40:name==="description"||name==="address"?500:150}
          onChange={event=>{setText(event.target.value); setError("");}}/>
        {options && <Button variant="outline" onClick={()=>{setText("");setError("");}}>همه</Button>}
        {!options && <Button type="submit" disabled={!text.trim()}>ادامه</Button>}
      </div>}
      {monetary && <div className="flex items-center gap-2">
        {!explicitUnit && (["ریال","تومان"] as const).map(item=><Button key={item} variant={unit===item?"primary":"outline"} aria-pressed={unit===item} onClick={()=>{setUnit(item);setError("");}}>{item}</Button>)}
        {amount && !amount.needsUnit && <span>{BigInt(amount.rial).toLocaleString("fa-IR")} ریال</span>}
      </div>}
      {matches && <div className="max-h-44 space-y-2 overflow-auto">
        {normalized && matches.length>1 && <p>چند مورد پیدا شد. کدام را انتخاب می‌کنید؟</p>}
        {!matches.length && <p>نتیجه‌ای پیدا نشد. «همه» را انتخاب کنید.</p>}
        {matches.map(item=><button type="button" className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-right hover:border-emerald-500" key={item.value} onClick={()=>choose(item.value,requested?.quantity)}>
          <span>{item.label}</span><span className="text-xs text-slate-500">{item.description}</span>
        </button>)}
      </div>}
    </>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {back && <Button variant="ghost" onClick={back}>بازگشت</Button>}
    {!field.required && <Button variant="ghost" onClick={()=>choose("")}>پاک کردن</Button>}
  </form>;
}
