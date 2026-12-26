"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/primitives";
import { organizationFetch } from "@/lib/organization-fetch";
import { DateObject } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import gregorian from "react-date-object/calendars/gregorian";
import { type Operation, operationLabels, quantityValue } from "@/lib/assistant-operations";
import { normalizeEntry } from "@/lib/assistant-entry";
import { calculateInvoice } from "@/lib/invoice-calculation";
import { EntryQuestion, type EntryField, displayValue } from "./entry-question";

type Choice = {value:string; label:string; description?:string};
type Data = {
  organization:{id:string;name:string}; year:{id:string;name:string;startDate:string;endDate:string}|null;
  members:(Choice & {role:string})[]; parties:Choice[]; products:(Choice & {price:string})[]; accounts:(Choice & {type:string})[]; number:number;
};
type Values = Record<string,string>;
type Props = {
  action:Operation; yearId:string; seed?:{fields?:Values;hints?:Values}; organizationId:string;
  onComplete:(result:{content:string;nextSteps?:{href:string;label:string}[]})=>void;
};
const types = {ASSET:"دارایی",LIABILITY:"بدهی",EQUITY:"سرمایه",REVENUE:"درآمد",EXPENSE:"هزینه"};
const choices = (items:Record<string,string>)=>Object.entries(items).map(([value,label])=>({value,label}));
const field = (name:string,label:string,options?:Choice[],required=true):EntryField => ({name,label,options,required});
const endpoints:Record<Operation,string> = {
  ROLE:"organization/members",REVOKE:"organization/members",
  SALE:"invoices",PURCHASE:"purchase-invoices",JOURNAL:"journal-entries",ACCOUNT:"ledger-accounts",
  YEAR:"fiscal-years",ORGANIZATION:"organization",MEMBER:"organization/members",
};
const destinations:Record<Operation,string> = {
  ...endpoints, ACCOUNT:"accounts", JOURNAL:"journal", MEMBER:"organization",ROLE:"organization",REVOKE:"organization",
};
const rial = (value:string|bigint)=>BigInt(value).toLocaleString("fa-IR")+" ریال";

export function OperationCard(props:Props) {
  const [data,setData]=useState<Data>();
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);
  const {action,organizationId,onComplete}=props;
  useEffect(()=>{
    const controller=new AbortController();
    async function load() {
      try {
        const response=await organizationFetch("/api/ai/workflows",{method:"POST",headers:{"content-type":"application/json"},
          body:JSON.stringify({action}),signal:controller.signal});
        const result=await response.json();
        if (!response.ok) throw new Error(result.error);
        if (result.workflow.organization.id!==organizationId) throw new Error("سازمان تغییر کرده است. صفحه را بازخوانی کنید.");
        if(!controller.signal.aborted) setData(result.workflow);
      } catch(reason) {
        if(!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "دریافت اطلاعات انجام نشد.");
      }
    }
    void load();
    return ()=>controller.abort();
  },[action,organizationId,retry]);
  const needsYear=["SALE","PURCHASE","JOURNAL"].includes(action);
  const blocked=data && (needsYear ? !data.year || props.yearId!==data.year.id : action==="YEAR" && !!data.year);
  return <section className="space-y-3 border-t border-slate-200 p-5 text-sm" aria-label="تکمیل عملیات">
    {!data && !error && <p role="status">در حال بررسی اطلاعات سازمان…</p>}
    {error && <p role="alert">{error} <Button variant="outline" onClick={()=>{setError("");setRetry(n=>n+1);}}>تلاش دوباره</Button></p>}
    {blocked && <p>{needsYear?"سال مالی باز لازم است.":"یک سال مالی باز دارید. ابتدا وضعیت آن را در صفحهٔ سال مالی بررسی کنید."} <Link className="text-teal-700 underline" href="/dashboard/fiscal-years">مدیریت سال مالی</Link></p>}
    {data && !blocked ? <Editor {...props} data={data}/> : <Button variant="outline" onClick={()=>onComplete({content:"عملیات لغو شد."})}>لغو درخواست</Button>}
  </section>;
}

function proposedDates(name?:string):Values {
  const match=name?.match(/^سال مالی (1[34]\d{2})$/);
  if(!match)return {};
  const start=new DateObject({calendar:persian,year:Number(match[1]),month:1,day:1});
  const iso=(date:DateObject)=>new DateObject(date).convert(gregorian).format("YYYY-MM-DD");
  return {startDate:iso(start),endDate:iso(start.add(1,"year").subtract(1,"day"))};
}

function Editor({action,seed,data,onComplete}:Props & {data:Data}) {
  const router=useRouter();
  const purchase=action==="PURCHASE", invoice=purchase || action==="SALE", journal=action==="JOURNAL";
  const draft=journal || invoice;
  const [values,setValues]=useState<Values>(()=>({
    ...(journal ? {number:String(data.number)} : {}), ...seed?.fields,
    ...(action==="YEAR" ? proposedDates(seed?.fields?.name) : {}),
    ...(invoice && seed?.fields?.quantity ? {"0.quantity":seed.fields.quantity}:{}),
  }));
  const [rows,setRows]=useState(journal?[0,1]:[0]);
  const next=useRef(2);
  const [editing,setEditing]=useState("");
  const [review,setReview]=useState(false);
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);
  const busy=useRef(false);
  const questions:(EntryField & {key:string;row?:number})[]=[];
  function add(item:EntryField,row?:number) {
    questions.push({...item,row,key:row===undefined?item.name:row+"."+item.name});
  }
  if(invoice) {
    add(field("partyId",purchase?"تأمین‌کننده":"مشتری",data.parties));
    if(purchase)add(field("supplierReference","شمارهٔ فاکتور تأمین‌کننده"));
  }
  if(journal)add(field("number","شماره سند"));
  if(draft) {
    add(field("date","تاریخ شمسی"));
    add(field("description","شرح",undefined,journal));
  }
  if(action==="ACCOUNT") {
    add(field("type","نوع حساب",choices(types)));
    add(field("code","کد حساب"));
    add(field("name","نام حساب"));
    if(values.type)add(field("parentId","حساب والد",data.accounts.filter(a=>a.type===values.type),false));
  }
  const manage=action==="ROLE" || action==="REVOKE";
  const memberRoles:Record<string,string>={VIEWER:"مشاهده‌گر",ACCOUNTANT:"حسابدار",ADMIN:"مدیر"};
  if(manage)add(field("membershipId","عضو سازمان",data.members.map(m=>({...m,description:m.description+" · "+memberRoles[m.role]}))));
  if(action==="MEMBER" || action==="ROLE") {
    if(action==="MEMBER")add(field("email","ایمیل کاربر ثبت‌نام‌شده"));
    add(field("role","نقش",choices(memberRoles).filter(o=>!manage || o.value!==data.members.find(m=>m.value===values.membershipId)?.role)));
  }
  if(action==="YEAR") {
    add(field("name","نام سال مالی")); add(field("startDate","شروع سال")); add(field("endDate","پایان سال"));
  }
  if(action==="ORGANIZATION") add(field("name","نام جدید سازمان"));
  for (const index of rows) {
    if(journal) {
      add(field("accountId","حساب",data.accounts),index);
      add(field("side","سمت",choices({debit:"بدهکار",credit:"بستانکار"})),index);
      add(field("amount","مبلغ"),index);
    }
    if(invoice) {
      add(field("productId","کالا یا خدمت",data.products),index);
      add(field("quantity","تعداد"),index);
      add(field("unitPrice","قیمت واحد"),index);
      if(purchase)add(field("debitAccountId","حساب بدهکار خرید",data.accounts),index);
      add(field("discountAmount","تخفیف",undefined,false),index);
      add(field("taxAmount","مالیات",undefined,false),index);
    }
  }
  if(purchase && rows.some(i=>BigInt(values[i+".taxAmount"]||0)>0n))add(field("taxAccountId","حساب مالیات",data.accounts));
  const missing=questions.find(f=>f.required && !values[f.key]);
  const question=questions.find(f=>f.key===editing) ?? missing;
  const lines=rows.map(i=>({
    productId:values[i+".productId"],quantity:values[i+".quantity"],unitPrice:values[i+".unitPrice"],
    discountAmount:values[i+".discountAmount"]||"0",taxAmount:values[i+".taxAmount"]||"0",
    ...(purchase?{debitAccountId:values[i+".debitAccountId"]}:{}),
  }));
  const entries=rows.map(i=>({accountId:values[i+".accountId"],debit:values[i+".side"]==="debit"?values[i+".amount"]||"0":"0",credit:values[i+".side"]==="credit"?values[i+".amount"]||"0":"0"}));
  const debit=entries.reduce((sum,e)=>sum+BigInt(e.debit),0n),credit=entries.reduce((sum,e)=>sum+BigInt(e.credit),0n);
  let totals:ReturnType<typeof calculateInvoice>["totals"]|undefined;
  let issue="";
  if (!missing) {
    if(invoice) {
      try {totals=calculateInvoice(lines).totals;}
      catch {issue="تعداد، مبلغ ردیف‌ها و تخفیف را بررسی کنید.";}
    }
    if(journal && (debit!==credit || debit===0n || new Set(entries.map(e=>e.accountId)).size<2))issue="سند باید متوازن و دارای حداقل دو حساب متفاوت باشد.";
    if(draft && data.year && (values.date<data.year.startDate.slice(0,10)||values.date>data.year.endDate.slice(0,10)))issue="تاریخ خارج از سال مالی است.";
    if(action==="YEAR" && values.endDate<=values.startDate)issue="پایان سال باید پس از شروع باشد.";
  }
  function choose(raw:string,quantity?:string) {
    if(!question)return;
    const {name,key,row}=question;
    const value=name==="quantity"?quantityValue(raw):["number","code"].includes(name)?normalizeEntry(raw):raw;
    if(name==="quantity" && (!/^(0|[1-9]\d{0,14})(\.\d{1,3})?$/.test(value) || Number(value)<=0)) {setError("تعداد مثبت با حداکثر سه رقم اعشار وارد کنید.");return;}
    if(name==="number" && (!/^[1-9]\d*$/.test(value)||Number(value)>2147483647)){setError("شمارهٔ سند معتبر نیست.");return;}
    if(name==="code" && !/^\d{1,20}$/.test(value)){setError("کد باید بین ۱ تا ۲۰ رقم باشد.");return;}
    setValues(current=>({...current,[key]:value,...(name==="type"?{parentId:""}:{}),...(name==="membershipId"?{role:""}:{}),
      ...(quantity?{[row+".quantity"]:quantity}:{}),
      ...(name==="productId" && value!==current[key]?{[row+".unitPrice"]:data.products.find(p=>p.value===value)?.price??""}:{})}));
    setError(""); setEditing("");
  }
  async function save(){
    if(!review||busy.current||issue||missing)return;
    const common={date:values.date,description:values.description,fiscalYearId:data.year?.id};
    const payload=invoice?{...common,lines,...(purchase?{supplierId:values.partyId,supplierReference:values.supplierReference,taxAccountId:totals?.taxAmount==="0"?null:values.taxAccountId}:{customerId:values.partyId})}
      :journal?{...common,number:Number(values.number),lines:entries}
      :action==="ACCOUNT"?{name:values.name,type:values.type,code:values.code,parentId:values.parentId||null}
      :action==="YEAR"?{name:values.name,startDate:values.startDate,endDate:values.endDate}
      :action==="ROLE"?{role:values.role}:action==="REVOKE"?undefined:action==="MEMBER"?{email:values.email,role:values.role}
      :{name:values.name,organizationId:data.organization.id};
    busy.current=true;setSaving(true);setError("");
    try {
      const response=await organizationFetch("/api/"+endpoints[action]+(manage?"/"+encodeURIComponent(values.membershipId):""),{
        method:action==="REVOKE"?"DELETE":action==="ORGANIZATION" || action==="ROLE"?"PATCH":"POST",
        headers:{"content-type":"application/json","x-expected-organization-id":data.organization.id},
        body:JSON.stringify(payload),
      });
      const result=await response.json();
      if(!response.ok){setError(result.error || "ثبت انجام نشد.");return;}
      const path="/dashboard/"+destinations[action];
      onComplete({content:operationLabels[action]+" با موفقیت انجام شد."+(draft?" ثبت نهایی جداگانه انجام می‌شود.":""),
        nextSteps:[{label:"مشاهده در حسابا",href:journal?path+"?focus="+result.entry.id+"#journal-"+result.entry.id:path}]});
      if(!draft)router.refresh();
    }catch{setError("پاسخ سرور دریافت نشد. پیش از تلاش مجدد، وضعیت ثبت را بررسی کنید.");}
    finally{busy.current=false;setSaving(false);}
  }
  return <>
    <div className="flex items-center justify-between">
      <strong>{review?"پیش‌نمایش · ":""}{operationLabels[action]}</strong>
      <Button variant="ghost" disabled={saving} onClick={()=>onComplete({content:"عملیات لغو شد."})}>لغو درخواست</Button>
    </div>
    <p>{data.organization.name}{draft && " · "+data.year?.name}</p>
    {manage && <p className="rounded-xl bg-amber-50 p-3">{action==="ROLE"?"نقش جدید پس از تأیید اعمال می‌شود.":"دسترسی این عضو به سازمان حذف می‌شود. اطلاعات مالی باقی می‌ماند."}</p>}
    {action==="MEMBER" && <p className="rounded-xl bg-amber-50 p-3">عضو باید قبلاً ثبت‌نام کرده باشد. با تأیید، دسترسی نقش انتخابی را دریافت می‌کند.</p>}
    <div className="grid grid-cols-2 gap-2">
      {questions.filter(f=>values[f.key] || (!f.required && !review)).map(f=><button type="button" key={f.key} disabled={review}
        className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-right enabled:hover:bg-teal-50"
        onClick={()=>{setEditing(f.key);setError("");}}>
        <span className="shrink-0 text-xs text-slate-500">{f.row!==undefined && (rows.indexOf(f.row)+1).toLocaleString("fa-IR")+" · "}{f.label}</span>
        <span className="break-all font-semibold">{values[f.key]?displayValue(f,values[f.key]):"+ افزودن"}</span>
      </button>)}
    </div>
    {question && !review && <EntryQuestion field={question} key={question.key+editing}
      initial={question.options?(!editing && !question.row ?seed?.hints?.[question.name]??"":""):values[question.key]??""}
      choose={choose} back={editing?()=>setEditing(""):undefined}/>}
    {journal && <p className="rounded-xl bg-slate-100 p-3">بدهکار {rial(debit)} · بستانکار {rial(credit)} · اختلاف {rial(debit>credit?debit-credit:credit-debit)}</p>}
    {totals && <p className="rounded-xl bg-teal-50 p-3">جمع {rial(totals.subtotal)} · تخفیف {rial(totals.discountAmount)} · مالیات {rial(totals.taxAmount)} · <strong>مبلغ نهایی {rial(totals.total)}</strong></p>}
    {(error||issue) && <p role="alert" className="text-red-700">{error||issue}</p>}
    {draft && !review && <div className="flex gap-3">
      <Button variant="outline" disabled={!!question||rows.length>=100} onClick={()=>setRows([...rows,next.current++])}>+ افزودن ردیف</Button>
      {rows.length>(journal?2:1) && <Button variant="ghost" onClick={()=>{setRows(rows.slice(0,-1));setEditing("");}}>حذف آخرین ردیف</Button>}
    </div>}
    {!question && !review && <Button disabled={!!issue} onClick={()=>{setReview(true);setError("");}}>بررسی و پیش‌نمایش</Button>}
    {review && <div className="flex gap-3">
      <Button loading={saving} onClick={save}>{draft?"تأیید و ذخیره پیش‌نویس":"تأیید نهایی و ثبت"}</Button>
      <Button disabled={saving} variant="outline" onClick={()=>{setReview(false);setError("");}}>بازگشت به ویرایش</Button>
    </div>}
  </>;
}
