"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";
import type { EntryAction, EntrySeed } from "@/lib/assistant-entry";
import { EntryQuestion, amountField, displayValue, type EntryField } from "./entry-question";
import { isOperation, type Operation } from "@/lib/assistant-operations";
import { OperationCard } from "./operation-card";
import { Button } from "@/components/ui/primitives";
import { chatLines } from "@/lib/chat-lines";
import { ModelStatus } from "./model-status";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

type Year = { status:"OPEN"|"CLOSED"; id: string; name: string; startDate: string; endDate: string };
type FinancialDraft = { kind: "INCOME" | "EXPENSE"; fiscalYearId: string; date: string; amount: string; description: string; paymentMethod: "CASH" | "BANK_TRANSFER" | "OTHER"; categoryAccountId: string; settlementAccountId: string };
type InvoiceDraft = { kind: "INVOICE"; fiscalYearId: string; customerId: string; date: string; description: string | null; lines: Array<{ productId: string; quantity: string; unitPrice: string; discountAmount: string; taxAmount: string }> };
type PartyDraft = { kind: "PARTY"; name: string; isCustomer: boolean; isSupplier: boolean; phone: string | null; email: string | null; address: string | null };
type ProductDraft = { kind: "PRODUCT"; code: string; name: string; type: "GOODS" | "SERVICE"; unit: string; salePrice: string; purchasePrice: string | null; description: string | null };
type Draft = FinancialDraft | InvoiceDraft | PartyDraft | ProductDraft;
type WorkflowAction = EntryAction | Operation | "PARTY_ACCOUNT_LINK";
type WorkflowSeed = EntrySeed & { hints?: Record<string,string>; partyId?: string; purpose?: "RECEIVABLE" | "PAYABLE" };
type NextStep = { label: string } & ({ href: string } | { action: WorkflowAction; seed: WorkflowSeed; prompt: string });
type Completion = { content: string; nextSteps?: NextStep[] };
type ChatMessage = Completion & { reportYear?: string; sections?: { content: string; report: { totals?: Record<string, string> } }[]; tips?: string[]; suggestions?: string[]; source?: string; id: number; role: "user" | "assistant"; draft?: Draft; workflowAction?: WorkflowAction; seed?: WorkflowSeed; totals?: Record<string, string>; navigation?: { title: string; href: string; description: string } };
const field = "block w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const nextStepClass = "rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100";
const money = (value: string) => BigInt(value).toLocaleString("fa-IR");
const kindLabel = (kind: Draft["kind"]) => kind === "INCOME" ? "درآمد" : kind === "EXPENSE" ? "هزینه" : kind === "INVOICE" ? "فاکتور فروش" : kind === "PARTY" ? "شخص" : "کالا یا خدمت";
const welcome: ChatMessage = { id: 0, role: "assistant", content: "سلام! من دستیار حسابا هستم. گزارش بگیرید یا عملیاتی مثل «امروز دو میلیون تومان بابت اجاره پرداخت کردم» بنویسید. موارد ناقص را می‌پرسم و قبل از ثبت، پیش‌نمایش می‌دهم." };

type SavedParty = { id: string; name: string; isCustomer: boolean; isSupplier: boolean };

function partyCompletion(party: SavedParty, canLinkAccounts: boolean): Completion {
  const role = party.isCustomer && party.isSupplier ? "مشتری و تأمین‌کننده" : party.isCustomer ? "مشتری" : "تأمین‌کننده";
  const nextSteps: NextStep[] = [];
  if (canLinkAccounts) {
    if (party.isCustomer) nextSteps.push({
      label: "اتصال حساب دریافتنی", action: "PARTY_ACCOUNT_LINK",
      seed: { partyId: party.id, purpose: "RECEIVABLE" },
      prompt: `حساب دریافتنی «${party.name}» را انتخاب کنید تا برای صدور فاکتور و ثبت دریافت آماده باشد.`,
    });
    if (party.isSupplier) nextSteps.push({
      label: "اتصال حساب پرداختنی", action: "PARTY_ACCOUNT_LINK",
      seed: { partyId: party.id, purpose: "PAYABLE" },
      prompt: `حساب پرداختنی «${party.name}» را انتخاب کنید تا بتوانید پرداخت‌های او را ثبت کنید.`,
    });
  }
  nextSteps.push({ label: "مشاهده فهرست اشخاص", href: "/dashboard/parties" });
  const followUp = canLinkAccounts ? "می‌خواهید همین‌جا حساب مرتبط را هم وصل کنیم؟" : "مدیر سازمان می‌تواند حساب مرتبط را از صفحه اشخاص وصل کند.";
  return { content: `«${party.name}» را به‌عنوان ${role} ثبت کردم. ${followUp}`, nextSteps };
}

function productCompletion(product: { name: string; code: string }): Completion {
  return {
    content: `«${product.name}» با کد «${product.code}» به فهرست کالا و خدمات اضافه شد. می‌توانید آن را در فاکتور فروش انتخاب کنید.`,
    nextSteps: [
      { label: "رفتن به فاکتورهای فروش", href: "/dashboard/invoices" },
      { label: "مشاهده کالا و خدمات", href: "/dashboard/products" },
    ],
  };
}

export function AssistantWorkspace({ demo, years, canDraft, canLinkAccounts, organizationId }: { demo:boolean; organizationId:string; years: Year[]; canDraft: boolean; canLinkAccounts: boolean }) {
  const [yearId, setYearId] = useState(years.find(y=>y.status==="OPEN")?.id ?? years[0]?.id ?? ""), [message, setMessage] = useState(""), [messages, setMessages] = useState<ChatMessage[]>([welcome]);
  const [pending, setPending] = useState(false), [error, setError] = useState(""), [confirmation, setConfirming] = useState<{ id: number; draft: Draft } | null>(null);
  const reportContext = useRef<{ fiscalYearId: string; topics: string[]; period: string } | undefined>(undefined);
  const guideHistory = useRef<Array<{role:"user" | "assistant";content:string}>>([]);
  const active = useRef<AbortController | null>(null);
  const chat = useRef<HTMLDivElement>(null);
  const [partial, setPartial] = useState("");
  const [sending, setSending] = useState(false);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    const node = chat.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, partial, pending]);
  const nextId = useRef(1);
  const draftInFlight = useRef(false);
  const entry = messages.find(item => item.workflowAction);
  const confirming = confirmation?.draft;
  function append(item: Omit<ChatMessage, "id">) {
    const id = nextId.current++;
    setMessages((list) => [...list, { ...item, id }]);
  }
  function complete(id: number, result: Completion) {
    setMessages((list) => list.map((item) => item.id === id ? { id, role: "assistant", ...result } : item));
  }
  async function send(event?: FormEvent<HTMLFormElement>, suggestion?: string) {
    event?.preventDefault(); const content = (suggestion ?? message).trim(); if (!content || pending || active.current || entry) return;
    const controller = new AbortController();
    active.current = controller; setSending(true);
    const history = guideHistory.current;
    const previous = reportContext.current;
    reportContext.current = undefined;
    const userMessageId = nextId.current;
    setError(""); setMessage(""); setPending(true); append({ role: "user", content });
    try {
      const response = await fetch("/api/ai/chat", { method: "POST", signal:controller.signal, headers: { Accept: "application/x-ndjson", "content-type": "application/json" }, body: JSON.stringify({ message: content, fiscalYearId: yearId || undefined, history, reportContext:previous, interactive:true }) });
      if (response.ok && response.body && response.headers.get("content-type")?.startsWith("application/x-ndjson")) {
        let answer = "";
        for await (const event of chatLines(response.body)) {
          if (!event || typeof event !== "object") continue;
          if ("error" in event) throw new Error(String(event.error));
          if ("text" in event && typeof event.text === "string") {
            answer += event.text;
            setPartial(answer);
          }
          if ("done" in event && event.done === true && "model" in event && typeof event.model === "string") {
            const meta = event as {model:string; navigation?: ChatMessage["navigation"]};
            guideHistory.current = [
              ...history.slice(-2),
              {role:"user", content:content.slice(0,400)},
              {role:"assistant", content:answer.trim().slice(0,400)},
            ];
            append({role:"assistant", content:answer.trim(), navigation:meta.navigation, source:meta.model});
            return;
          }
        }
        throw new Error("پاسخ مدل کامل نشد. دوباره تلاش کنید.");
      }
      const body = await response.json(); if (!response.ok) throw new Error(body.error || "پاسخ‌گویی دستیار انجام نشد.");
      if (body.kind === "report") {
        reportContext.current = body.reportContext;
        guideHistory.current = [];
        append({ role: "assistant", content: body.content, reportYear: yearId, sections: body.sections, tips: body.tips,
          suggestions: body.suggestions, source: "گزارش مستقیم حسابا · ریال", navigation: body.navigation });
        return;
      }
      if (body.kind==="workflow" && ["SALE","PURCHASE","JOURNAL","INCOME","EXPENSE","RECEIPT","SUPPLIER_PAYMENT"].includes(body.workflowAction)
        && !years.some(y=>y.id===yearId && y.status==="OPEN")) {
        append({role:"assistant",content:"برای ثبت، یک سال مالی باز را انتخاب کنید. سال بسته فقط برای گزارش در دسترس است."});return;
      }
      if (body.kind === "workflow") { append({ role: "assistant", content: body.content, workflowAction: body.workflowAction as WorkflowAction, seed:body.seed }); return; }
      if (body.kind !== "draft") { append({ role: "assistant", content: body.content, ...(body.navigation ? { navigation: body.navigation } : {}) }); return; }
      if (!canDraft) { append({ role: "assistant", content: "با نقش مشاهده‌گر امکان ساخت پیش‌نویس ندارید." }); return; }
      const draftRequest = body.scope === "MASTER_DATA" ? { message: content, scope: "MASTER_DATA" } : { message: content, fiscalYearId: yearId };
      const drafted = await fetch("/api/ai/draft", { signal:controller.signal, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draftRequest) });
      const draftBody = await drafted.json(); if (!drafted.ok) throw new Error(draftBody.error || "ساخت پیش‌نویس انجام نشد.");
      append({ role: "assistant", content: "پیش‌نویس پیشنهادی آماده است. پیش از ثبت، آن را بررسی کنید.", draft: draftBody.draft as Draft });
    } catch (reason) {
      setMessage(current => current || content);
      setMessages(items => items.filter(item => item.id !== userMessageId));
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "ارتباط با دستیار برقرار نشد.");
    } finally { active.current = null; setSending(false); setPartial(""); setPending(false); }
  }
  async function confirmDraft() {
    if (!confirmation || draftInFlight.current) return;
    const { draft, id } = confirmation;
    draftInFlight.current = true;
    setPending(true); setError("");
    try {
      const url = draft.kind === "PARTY" ? "/api/parties" : draft.kind === "PRODUCT" ? "/api/products" : draft.kind === "INVOICE" ? "/api/invoices" : "/api/transactions";
      const payload = draft.kind === "PARTY" ? { name: draft.name, isCustomer: draft.isCustomer, isSupplier: draft.isSupplier, phone: draft.phone, email: draft.email, address: draft.address } : draft.kind === "PRODUCT" ? { code: draft.code, name: draft.name, type: draft.type, unit: draft.unit, salePrice: draft.salePrice, purchasePrice: draft.purchasePrice, description: draft.description } : draft.kind === "INVOICE" ? { fiscalYearId: draft.fiscalYearId, customerId: draft.customerId, date: draft.date, description: draft.description, lines: draft.lines } : { fiscalYearId: draft.fiscalYearId, type: draft.kind, date: draft.date, amount: draft.amount, description: draft.description, paymentMethod: draft.paymentMethod, categoryAccountId: draft.categoryAccountId, settlementAccountId: draft.settlementAccountId };
      const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }); const body = await response.json(); if (!response.ok) throw new Error(body.error || "ثبت پیش‌نویس انجام نشد.");
      if (draft.kind === "PARTY") complete(id, partyCompletion(body.party, canLinkAccounts));
      else if (draft.kind === "PRODUCT") complete(id, productCompletion(body.product));
      else complete(id, {
        content: `پیش‌نویس ${kindLabel(draft.kind)} آماده است. برای بازبینی و ثبت نهایی، آن را در صفحه مربوط باز کنید.`,
        nextSteps: [draft.kind === "INVOICE"
          ? { label: "رفتن به فاکتورهای فروش", href: "/dashboard/invoices" }
          : { label: "رفتن به درآمد و هزینه", href: "/dashboard/transactions" }],
      });
      setConfirming(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ارتباط با سرور برقرار نشد."); }
    finally { draftInFlight.current = false; setPending(false); }
  }
  return <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"><header className="flex items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-l from-emerald-50 to-white px-5 py-5 sm:px-7"><div><p className="text-sm font-semibold text-emerald-700">دستیار حسابا</p><h2 className="mt-1 font-modam text-xl font-bold">گفت‌وگوی مالی شما</h2></div><ModelStatus /></header>
      <div ref={chat} aria-live="polite" className={(entry ? "max-h-40" : "h-[44vh] min-h-[320px]") + " overflow-y-auto space-y-5 bg-slate-50/60 p-5"}>{messages.map((item) => <article key={item.id} className={item.role === "user" ? "mr-auto max-w-[88%] rounded-2xl rounded-bl-md bg-emerald-700 px-4 py-3 text-sm leading-7 text-white" : "ml-auto max-w-[92%] rounded-2xl rounded-br-md border border-slate-200 bg-white px-4 py-3 text-sm leading-7 text-slate-800 shadow-sm"}>{item.source && <p className="mb-1 text-xs font-bold text-emerald-700"><bdi>{item.source}</bdi></p>}{item.sections ? <div className="space-y-3">
            {item.sections.map((section, index) => <div key={index} className="border-t border-slate-100 pt-2">
              <p className="whitespace-pre-wrap break-words">{section.content}</p>
              {section.report.totals && <ReportDetails totals={section.report.totals} />}
            </div>)}
            {!!item.tips?.length && <ul className="space-y-1 rounded-xl bg-teal-50 p-3 text-xs leading-6 text-teal-900">
              {item.tips.map((tip, index) => <li key={index}>{tip}</li>)}
            </ul>}
            {item === messages.at(-1) && item.reportYear === yearId && <div className="flex flex-wrap gap-2">
              {item.suggestions?.map(text => <button key={text} type="button" className={nextStepClass} disabled={pending}
                onClick={() => void send(undefined, text)}>{text}</button>)}
            </div>}
          </div> : <p className="whitespace-pre-wrap break-words">{item.content}</p>}{item.navigation && <Link href={item.navigation.href} className="mt-4 block rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 font-semibold text-emerald-900 hover:bg-emerald-100">رفتن به «{item.navigation.title}»<span className="mr-2 text-emerald-700">←</span><span className="mt-1 block text-xs font-normal leading-6 text-emerald-800">{item.navigation.description}</span></Link>}{!entry && item.draft && <DraftPreview draft={item.draft} onConfirm={() => { if (item.draft) setConfirming({ id: item.id, draft: item.draft }); }} />}
          {!entry && item.nextSteps && <div className="mt-3 flex flex-wrap gap-2">
            {item.nextSteps.map((step) => "href" in step
              ? <Link key={step.label} href={step.href} className={nextStepClass}>{step.label}</Link>
              : <button key={step.label} type="button" className={nextStepClass} onClick={() => {
                setMessages((list) => list.map((entry) => entry.id === item.id ? { ...entry, nextSteps: entry.nextSteps?.filter((choice) => choice.label !== step.label) } : entry));
                append({ role: "assistant", content: step.prompt, workflowAction: step.action, seed: step.seed });
              }}>{step.label}</button>)}
          </div>}
        </article>)}{partial ? <p className="whitespace-pre-wrap break-words rounded-2xl bg-white p-4 text-sm leading-8">{partial}</p> : pending && <div role="status" className="ml-auto w-fit rounded-2xl rounded-br-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">دستیار در حال پاسخ‌گویی است…</div>}</div>
      {demo && !entry && <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
        <span className="text-xs font-bold text-teal-800">نمونهٔ ارائه</span>
        {[
          ["تحلیل مالی","این ماه چقدر سود کردم؟"],
          ["بدهکاران","بیشترین بدهکارم کیه؟"],
          ["فاکتور","برای علی دو عدد چاپگر فاکتور فروش بزن"],
          ["هزینه","امروز دو میلیون تومان بابت اجاره نقدی پرداخت کردم"],
          ["مدل محلی","سود و زیان چیست؟ در یک جمله ساده توضیح بده"],
        ].map(([label,prompt])=><button key={label} type="button" disabled={pending} title={prompt}
          className="rounded-full bg-teal-50 px-3 py-2 text-xs font-medium text-teal-900 hover:bg-teal-100"
          onClick={()=>setMessage(prompt)}>{label}</button>)}
      </div>}
      {entry?.workflowAction ? isOperation(entry.workflowAction) ? <OperationCard yearId={yearId} key={entry.id} action={entry.workflowAction} organizationId={organizationId} seed={entry.seed} onComplete={result=>complete(entry.id,result)}/> : <WorkflowCard key={entry.id} action={entry.workflowAction} seed={entry.seed} years={years} defaultFiscalYearId={yearId} canLinkAccounts={canLinkAccounts} onComplete={result=>complete(entry.id,result)}/> : <form onSubmit={(event) => void send(event)} className="border-t border-slate-100 bg-white p-4 sm:p-5"><div className="flex items-end gap-3"><textarea aria-label="پیام به دستیار" onKeyDown={e => { if(e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {e.preventDefault(); void send();} }} value={message} onChange={(event) => setMessage(event.target.value)} rows={2} maxLength={1500} placeholder="پیامتان را بنویسید…" className={`${field} resize-none`} />{sending ? <Button variant="outline" onClick={() => active.current?.abort()}>توقف</Button> : <Button type="submit" disabled={pending || !message.trim()}>ارسال</Button>}</div>{error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-700">{error}</p>}</form>}
    </section>
    <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-modam text-lg font-bold">زمینه مالی</h2><label className="mt-5 block text-sm font-medium">سال مالی<select value={yearId} onChange={(event) => { reportContext.current = undefined; guideHistory.current = []; setYearId(event.target.value); }} disabled={!years.length || pending || !!entry} className={`mt-2 ${field}`}>{years.length ? years.map((year) => <option key={year.id} value={year.id}>{year.name}{year.status==="CLOSED"?" · بسته":""}</option>) : <option>سال مالی ندارید</option>}</select></label><p className="mt-4 text-xs leading-6 text-slate-500">سال انتخابی فقط برای گزارش‌ها و پیش‌نویس مالی استفاده می‌شود.</p><div className="mt-5 max-h-[39vh] space-y-2 overflow-y-auto pe-1"><div className="flex items-center justify-between"><p className="text-sm font-semibold">پیشنهادهای سریع</p><Button variant="ghost" disabled={pending || !!entry || messages.length < 2} onClick={() => {guideHistory.current = [];setMessages([welcome]);setError("");setMessage("");}}>گفت‌وگوی جدید</Button></div>{["سود و تراز این ماه", "بدهکاران و طلبکاران", "خلاصه عملکرد این سال را بگو", "این ماه چقدر سود کردم؟", "بیشترین بدهکارم کیه؟", "طلبکاران را نشان بده", "سود و زیان این سال چقدر است؟", "تراز آزمایشی را نشان بده", "کدینگ حساب‌ها چیست و کجاست؟", ...(canDraft ? ["یک مشتری جدید ثبت کن", "یک تأمین‌کننده جدید ثبت کن", "یک کالای جدید ثبت کن", "یک خدمت جدید تعریف کن", "دریافت از مشتری ثبت کن", "پرداخت به تأمین‌کننده ثبت کن", "یک پیش‌نویس درآمد بساز", "یک پیش‌نویس هزینه بساز", "یک فاکتور فروش بساز", "فاکتور خرید ثبت کن", "یک سند حسابداری بساز"] : []), ...(canLinkAccounts?["یک حساب جدید بساز","سال مالی جدید ایجاد کن","نام سازمان را تغییر بده","کاربر جدید اضافه کن","نقش عضو را تغییر بده","دسترسی عضو را حذف کن"]:[]), "دریافت از مشتری را از کجا ثبت کنم؟", "پرداخت به تأمین‌کننده کجاست؟", "چگونه سال مالی را ببندم؟"].map((item) => <button key={item} type="button" disabled={pending || !!entry} onClick={() => void send(undefined, item)} className="block w-full rounded-xl bg-slate-50 px-3 py-2.5 text-right text-sm text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 disabled:opacity-50">{item}</button>)}</div></aside>
    {confirming && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4" role="dialog" aria-modal="true" aria-labelledby="ai-confirm-title"><div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"><h2 id="ai-confirm-title" className="font-modam text-xl font-bold">ثبت پیش‌نویس پیشنهادی</h2><p className="mt-3 text-sm leading-7 text-slate-600">{confirming.kind === "PARTY" || confirming.kind === "PRODUCT" ? `این اقدام ${kindLabel(confirming.kind)} را ثبت می‌کند.` : `این اقدام یک پیش‌نویس ${kindLabel(confirming.kind)} ایجاد می‌کند. ثبت نهایی عملیات مالی جداگانه است.`}</p><div className="mt-6 flex flex-wrap gap-3"><button type="button" disabled={pending} onClick={() => void confirmDraft()} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{pending ? "در حال ثبت…" : confirming.kind === "PARTY" || confirming.kind === "PRODUCT" ? "تأیید و ثبت" : "تأیید و ثبت پیش‌نویس"}</button><button type="button" disabled={pending} onClick={() => setConfirming(null)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">انصراف</button></div></div></div>}
  </div>;
}
function ReportDetails({ totals }: { totals: Record<string, string> }) { return <dl className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">{Object.entries(totals).map(([key, value]) => <div key={key} className="flex justify-between gap-3"><dt>{key === "revenue" ? "درآمد" : key === "expenses" ? "هزینه" : key === "profit" ? "سود/زیان" : key === "debit" ? "بدهکار" : key === "credit" ? "بستانکار" : key === "debitBalance" ? "مانده بدهکار" : key === "creditBalance" ? "مانده بستانکار" : key}</dt><dd className="font-semibold">{money(value)} ریال</dd></div>)}</dl>; }
function DraftPreview({ draft, onConfirm }: { draft: Draft; onConfirm: () => void }) { const date = "date" in draft ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${draft.date}T00:00:00.000Z`)) : null; return <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm leading-7 text-emerald-950"><p className="font-semibold">پیشنهاد: {kindLabel(draft.kind)}</p>{date && <p>تاریخ: {date}</p>}{draft.kind === "PARTY" ? <><p>نام: {draft.name}</p><p>نقش: {[draft.isCustomer && "مشتری", draft.isSupplier && "تأمین‌کننده"].filter(Boolean).join(" و ")}</p>{draft.phone && <p>تلفن: {draft.phone}</p>}{draft.email && <p>ایمیل: {draft.email}</p>}</> : draft.kind === "PRODUCT" ? <><p>کد: {draft.code}</p><p>نام: {draft.name}</p><p>نوع: {draft.type === "GOODS" ? "کالا" : "خدمت"}</p><p>واحد: {draft.unit}</p><p>قیمت فروش: {money(draft.salePrice)} ریال</p></> : draft.kind === "INVOICE" ? <><p>تعداد اقلام: {draft.lines.length}</p><p>شرح: {draft.description || "—"}</p></> : <><p>مبلغ: {money(draft.amount)} ریال</p><p>شرح: {draft.description}</p></>}<button type="button" onClick={onConfirm} className="mt-4 w-full rounded-lg border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-white">بررسی و تأیید ثبت پیش‌نویس</button></div>; }

type WorkflowField = { name: string; label: string; required: boolean; allowAgentChoice: boolean; options: Array<{ value: string; label: string; description?: string; remaining?: string }> };
type Workflow = { action: WorkflowAction; title: string; description: string; fields: WorkflowField[]; next: string };

function WorkflowCard({ action, seed, years, defaultFiscalYearId, canLinkAccounts, onComplete }: {
  action: WorkflowAction; seed?: WorkflowSeed; years:Year[]; defaultFiscalYearId: string;
  canLinkAccounts: boolean; onComplete: (result: Completion) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => ({
    ...seed?.fields,
    fiscalYearId: ["RECEIPT","SUPPLIER_PAYMENT","INCOME","EXPENSE"].includes(action) ? defaultFiscalYearId : "",
    partyId: seed?.partyId ?? "",
    purpose: seed?.purpose ?? "",
  }));
  const [editing,setEditing] = useState("");
  const [revision,setRevision] = useState(0);
  const [workflow, setWorkflow] = useState<Workflow | null>(null), [error, setError] = useState(""), [loading, setLoading] = useState(true), [review, setReview] = useState(false), [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const paymentRequestKeys = useRef(new Map<string, string>());
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/ai/workflows", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, fiscalYearId: values.fiscalYearId || undefined, partyId: values.partyId || undefined, purpose: values.purpose || undefined }) })
      .then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error || "دریافت گزینه‌ها انجام نشد."); if (!cancelled) setWorkflow(body.workflow as Workflow); })
      .catch((reason) => { if (!cancelled) {setWorkflow(null);setError(reason instanceof Error ? reason.message : "دریافت گزینه‌ها انجام نشد.");} })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [action, values.fiscalYearId, values.partyId, values.purpose, revision]);
  function choose(name: string, value: string) {
    if (inFlight.current || (values[name] ?? "") === value) return;
    setReview(false);
    setError("");
    if (name === "fiscalYearId" || name === "partyId" || name === "purpose") setLoading(true);
    setValues((current) => ({
      ...current, [name]: value,
      ...(name === "purpose" ? { partyId: "", accountId: "" } : {}),
      ...(name === "partyId" || name === "fiscalYearId" ? { allocations: "" } : {}),
    }));
  }
  const transaction = action === "INCOME" || action === "EXPENSE";
  const payment = action === "RECEIPT" || action === "SUPPLIER_PAYMENT";
  const fields: EntryField[] = (workflow?.fields ?? []).map(field => {
    const free = (action === "CREATE_PARTY" || action === "CREATE_PRODUCT") && !["role","type"].includes(field.name);
    return free ? {...field, options:undefined} : field;
  });
  if (transaction || payment) fields.push(
    {name:"amount",label:"مبلغ",required:true},
    {name:"date",label:"تاریخ شمسی",required:true},
    {name:"description",label:transaction?"شرح":"شرح (اختیاری)",required:transaction},
  );
  const missing = fields.find(f=>f.required && (!values[f.name]?.trim() || (f.options && !f.options.some(o=>o.value===values[f.name]))));
  const selectedYear=years.find(y=>y.id===values.fiscalYearId);
  const invoice=fields.find(f=>f.name==="allocations")?.options?.find(o=>o.value===values.allocations);
  const issue = values.amount === "0" ? "مبلغ باید بیشتر از صفر باشد." :
    selectedYear && values.date && (values.date < selectedYear.startDate || values.date > selectedYear.endDate) ? "تاریخ را در محدودهٔ سال مالی انتخاب کنید." :
    invoice?.remaining && values.amount && BigInt(values.amount)>BigInt(invoice.remaining) ? "مبلغ از مانده فاکتور بیشتر است. مبلغ یا فاکتور را تغییر دهید." : "";
  const question = fields.find(f=>f.name===editing) ?? missing;
  const required = workflow && !loading && !question && !issue && (action!=="RECEIPT" || !!invoice);
  async function execute() {
    if (!review || !required || inFlight.current) return;
    inFlight.current = true;
    setSaving(true); setError("");
    try {
      let requestKey: string | undefined;
      if (payment) {
        const fingerprint = JSON.stringify([values.fiscalYearId, values.partyId, values.date, values.amount, values.method, values.settlementAccountId, values.description || null, values.allocations || null]);
        requestKey = paymentRequestKeys.current.get(fingerprint) ?? crypto.randomUUID();
        paymentRequestKeys.current.set(fingerprint, requestKey);
      }
      const url = transaction ? "/api/transactions" : action === "CREATE_PARTY" ? "/api/parties" : action === "CREATE_PRODUCT" ? "/api/products" : action === "PARTY_ACCOUNT_LINK" ? `/api/parties/${values.partyId}/accounts` : action === "RECEIPT" ? "/api/receipts" : "/api/supplier-payments";
      const payload = transaction ? {fiscalYearId:values.fiscalYearId,type:action,amount:values.amount,date:values.date,description:values.description,paymentMethod:values.method,settlementAccountId:values.settlementAccountId,categoryAccountId:values.categoryAccountId} : action === "CREATE_PARTY" ? { name: values.name, isCustomer: values.role === "CUSTOMER" || values.role === "BOTH", isSupplier: values.role === "SUPPLIER" || values.role === "BOTH", phone: values.phone || null, email: values.email || null, address: values.address || null } : action === "CREATE_PRODUCT" ? { code: values.code, name: values.name, type: values.type, unit: values.unit, salePrice: values.salePrice, purchasePrice: values.purchasePrice || null, description: values.description || null } : action === "PARTY_ACCOUNT_LINK" ? { purpose: values.purpose, accountId: values.accountId } : action === "RECEIPT" ? { requestKey, fiscalYearId: values.fiscalYearId, partyId: values.partyId, date: values.date, amount: values.amount, method: values.method, settlementAccountId: values.settlementAccountId, description: values.description || null, allocations: [{ invoiceId: values.allocations, amount: values.amount }] } : { requestKey, fiscalYearId: values.fiscalYearId, partyId: values.partyId, date: values.date, amount: values.amount, method: values.method, settlementAccountId: values.settlementAccountId, description: values.description || null };
      const response = await fetch(url, { method: action === "PARTY_ACCOUNT_LINK" ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || "ثبت عملیات انجام نشد.");
      if (transaction) onComplete({content:workflow.title+" به مبلغ "+money(values.amount)+" ریال ذخیره شد.",nextSteps:[{label:"بررسی و ثبت نهایی",href:"/dashboard/transactions"}]});
      else if (action === "CREATE_PARTY") onComplete(partyCompletion(body.party, canLinkAccounts));
      else if (action === "CREATE_PRODUCT") onComplete(productCompletion(body.product));
      else if (action === "PARTY_ACCOUNT_LINK") {
        const receivable = values.purpose === "RECEIVABLE";
        const person = workflow?.fields.find((field) => field.name === "partyId")?.options.find((option) => option.value === values.partyId)?.label;
        const account = workflow?.fields.find((field) => field.name === "accountId")?.options.find((option) => option.value === values.accountId)?.label;
        onComplete({
          content: `حساب «${account}» به‌عنوان حساب ${receivable ? "دریافتنی" : "پرداختنی"} «${person}» متصل است.`,
          nextSteps: [{
            label: receivable ? "ثبت دریافت برای همین مشتری" : "ثبت پرداخت برای همین تأمین‌کننده",
            action: receivable ? "RECEIPT" : "SUPPLIER_PAYMENT",
            seed: { partyId: values.partyId },
            prompt: `اطلاعات ${receivable ? "دریافت از" : "پرداخت به"} «${person}» را وارد کنید.`,
          }, ...(receivable ? [{ label: "رفتن به فاکتورهای فروش", href: "/dashboard/invoices" }] : [])],
        });
      } else {
        const receipt = action === "RECEIPT";
        const saved = receipt ? body.receipt : body.payment;
        const invoice = saved.allocations?.[0]?.invoice?.number;
        onComplete({
          content: `${receipt ? "دریافت از" : "پرداخت به"} «${saved.party.name}» به مبلغ ${money(saved.amount)} ریال ثبت شد.${invoice == null ? "" : ` مبلغ به فاکتور شماره ${Number(invoice).toLocaleString("fa-IR")} تخصیص یافت.`}`,
          nextSteps: [
            { label: "مشاهده اسناد حسابداری", href: "/dashboard/journal" },
            receipt ? { label: "بررسی مانده فاکتورها", href: "/dashboard/reports/party-balances" } : { label: "مشاهده پرداخت‌ها", href: "/dashboard/supplier-payments" },
          ],
        });
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ثبت عملیات انجام نشد."); }
    finally { inFlight.current = false; setSaving(false); }
  }
  return <section className="space-y-3 border-t border-slate-200 bg-white p-5 text-sm" aria-label="تکمیل درخواست">
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-base font-bold">{review ? "پیش‌نمایش · " : ""}{workflow?.title || "آماده‌سازی درخواست"}</h3>
      <Button variant="ghost" disabled={saving} onClick={()=>onComplete({content:"درخواست لغو شد."})}>لغو درخواست</Button>
    </div>
    {loading ? <p role="status">در حال دریافت گزینه‌های مجاز…</p> : workflow && <>
      <p className="leading-6 text-slate-600">{workflow.description}</p>
      <div className="grid grid-cols-2 gap-2">
        {fields.filter(f=>values[f.name] || (!f.required && !review)).map(f=>
          <button key={f.name} type="button" disabled={review || saving} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-right enabled:hover:bg-emerald-50" onClick={()=>{setEditing(f.name);setError("");}}>
            <span className="shrink-0 text-xs text-slate-500">{f.label}</span>
            <span className="break-all font-semibold">{values[f.name]?displayValue(f,values[f.name]):"+ افزودن"}</span>
          </button>)}
      </div>
      {question && !review && <EntryQuestion key={question.name+":"+editing} field={question}
        initial={question.options ? (question.name==="partyId" && !editing ? seed?.partyQuery ?? "" : "") :
          values[question.name] || (amountField(question.name) && question.name!=="purchasePrice" ? seed?.amountHint ?? "" : "")}
        choose={value=>{choose(question.name,value);setEditing("");}}
        back={editing ? ()=>setEditing(""):undefined}/>}
      {issue && <p className="text-rose-700" role="alert">{issue}</p>}
      {!question && !review && <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">برای ویرایش روی هر مقدار کلیک کنید.</p>
        <Button disabled={!required} onClick={()=>setReview(true)}>بررسی و پیش‌نمایش</Button>
      </div>}
      {review && <div className="space-y-3 rounded-xl bg-amber-50 p-4">
        <p>{transaction ? "با تأیید شما پیش‌نویس ایجاد می‌شود." : payment ? "با تأیید، مبلغ در حساب‌ها ثبت و سند مالی صادر می‌شود." : "با تأیید، اطلاعات در سازمان ثبت می‌شود."}</p>
        <div className="flex gap-2"><Button loading={saving} disabled={!required} onClick={execute}>{transaction?"تأیید و ذخیره پیش‌نویس":"تأیید نهایی و ثبت"}</Button>
        <Button disabled={saving} variant="outline" onClick={()=>{setReview(false);setError("");}}>بازگشت به ویرایش</Button></div>
      </div>}
    </>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
    {!workflow && !loading && <Button variant="outline" onClick={()=>{setError("");setLoading(true);setRevision(n=>n+1);}}>تلاش دوباره</Button>}
  </section>;
}
