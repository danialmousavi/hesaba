import { normalizeEntry } from "./assistant-entry";

export const operations = ["SALE", "PURCHASE", "JOURNAL", "ACCOUNT", "YEAR", "ORGANIZATION", "MEMBER", "ROLE", "REVOKE"] as const;
export type Operation = typeof operations[number];
export const operationLabels:Record<Operation,string> = {
  ROLE:"تغییر نقش عضو", REVOKE:"حذف دسترسی عضو",
  SALE:"پیش‌نویس فاکتور فروش", PURCHASE:"پیش‌نویس فاکتور خرید", JOURNAL:"پیش‌نویس سند حسابداری",
  ACCOUNT:"ایجاد حساب", YEAR:"ایجاد سال مالی", ORGANIZATION:"تغییر نام سازمان", MEMBER:"افزودن عضو",
};
export function isOperation(value:string):value is Operation {
  return operations.some(action=>action===value);
}
export function requiresAdmin(action:Operation) {
  return !["SALE","PURCHASE","JOURNAL"].includes(action);
}

export function operationFrom(raw:string):Operation|null {
  const text=normalizeEntry(raw);
  if (/نکن|نساز|نمی خوا|راهنما|[؟?]|چگونه|چطور/.test(text)) return null;
  if (/دسترسی|عضو|کاربر/.test(text) && /حذف کن|قطع کن|لغو کن/.test(text)) return "REVOKE";
  if (/نقش|دسترسی/.test(text) && /تغییر بده|تغییر کن|عوض کن|تغییر ده/.test(text)) return "ROLE";
  if (/چگونه|چطور|چیه|چیست|کجا|راهنما|[؟?]|نکن|نساز|لغو|حذف|گزارش|ثبت شده|بستن|ببند/.test(text)) return null;
  if (!/ساخت|بساز|بزن|ثبت|ایجاد|تعریف|اضافه|تغییر|عوض|صادر|پیش نویس|پیشنویس|عضو کن|درست کن/.test(text)) return null;
  if (/فاکتور|صورتحساب|صورت حساب/.test(text)) return /خرید|ت[اأ]مین ?کننده/.test(text) ? "PURCHASE" : "SALE";
  if (/کاربر|عضو|اعضا|ایمیل|@/.test(text) && !/مشتری|ت[اأ]مین ?کننده/.test(text)) return "MEMBER";
  if (/سال مالی/.test(text)) return "YEAR";
  if (/نام (?:سازمان|شرکت)|اسم (?:سازمان|شرکت)/.test(text) && /تغییر|عوض/.test(text)) return "ORGANIZATION";
  if (/سند/.test(text)) return "JOURNAL";
  if (/(?:^| )حساب |کدینگ/.test(text) && !/حساب (?:پرداختنی|دریافتنی)|طرف حساب|حسابدار/.test(text)) return "ACCOUNT";
  return null;
}

const counts:Record<string,string> = {یک:"1",دو:"2",سه:"3",چهار:"4",پنج:"5",شش:"6",هفت:"7",هشت:"8",نه:"9",ده:"10"};
export function quantityValue(text:string) {
  const value=normalizeEntry(text).replace("٫",".");
  return Object.hasOwn(counts,value)?counts[value]:value;
}
export function productRequest(raw:string) {
  const match=normalizeEntry(raw).match(/^(\S+) (?:عدد|دستگاه|بسته|واحد) (.+)$/);
  if (!match) return null;
  const quantity=quantityValue(match[1]);
  if(!/^(0|[1-9]\d{0,14})(\.\d{1,3})?$/.test(quantity) || Number(quantity)<=0)return null;
  return {quantity,query:match[2]};
}

export function operationSeed(action:Operation,raw:string) {
  const text=normalizeEntry(raw);
  const fields: Record<string,string> = {};
  const hints: Record<string,string> = {};
  if (action==="MEMBER" || action==="ROLE" || action==="REVOKE") {
    fields.email=text.match(/[\w.+-]+@[\w.-]+\.\w+/)?.[0] ?? "";
    if (action!=="MEMBER") { hints.membershipId=fields.email;delete fields.email; }
    if (action==="ROLE" || action==="REVOKE") return {fields,hints};
    if (/حسابدار/.test(text)) fields.role="ACCOUNTANT";
    else if (/مشاهده|بیننده/.test(text)) fields.role="VIEWER";
    else if (/مدیر/.test(text)) fields.role="ADMIN";
  }
  if (action==="ORGANIZATION") fields.name=text.match(/ به (.+?) (?:تغییر|عوض)/)?.[1] ?? "";
  if (action==="ACCOUNT") {
    const kind = Object.entries({ASSET:"دارایی",LIABILITY:"بدهی",EQUITY:"سرمایه",REVENUE:"درآمد",EXPENSE:"هزینه"}).find(([,label])=>text.includes(label));
    if (kind) fields.type=kind[0];
    fields.code=text.match(/کد[: ]+(\d+)/)?.[1] ?? "";
    fields.name=text.match(/(?:به نام|حساب) (.+?) (?:با کد|رو |را |بساز|ایجاد|تعریف|ثبت)/)?.[1]?.replace(/^به نام /,"") ?? "";
  }
  if (fields.name==="جدید" || fields.name==="جدید به نام") delete fields.name;
  if (action==="YEAR") {
    const year=text.match(/سال مالی (1[34]\d{2})/);
    if(year)fields.name="سال مالی "+year[1];
  }
  if (action==="SALE" || action==="PURCHASE") {
    const party=text.match(/(?:برای|از) (.+?)(?: فاکتور| به مبلغ| به تعداد| بابت| شامل| ثبت کن| بزن| بساز|،|$)/)?.[1];
    if(party) hints.partyId=party.replace(/^(مشتری|ت[اأ]مین ?کننده) /,"");
    const item=text.match(/(\d+(?:[.٫]\d+)?|یک|دو|سه|چهار|پنج) (?:عدد|دستگاه|بسته|واحد) (.+?)(?: برای| از | فاکتور| به قیمت| با قیمت| ثبت| بزن| بساز|،|$)/);
    if(item) {
      fields.quantity=quantityValue(item[1]);
      hints.productId=item[2];
      if(party) hints.partyId=hints.partyId.split(item[1]+" ")[0].trim();
    }
  }
  return {fields,hints};
}
