"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import DatePicker, { DateObject } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import gregorian from "react-date-object/calendars/gregorian";
import persianFa from "react-date-object/locales/persian_fa";
import gregorianEn from "react-date-object/locales/gregorian_en";

type Year = { id: string; name: string; startDate: string; endDate: string };
type FinancialDraft = { kind: "INCOME" | "EXPENSE"; fiscalYearId: string; date: string; amount: string; description: string; paymentMethod: "CASH" | "BANK_TRANSFER" | "OTHER"; categoryAccountId: string; settlementAccountId: string };
type InvoiceDraft = { kind: "INVOICE"; fiscalYearId: string; customerId: string; date: string; description: string | null; lines: Array<{ productId: string; quantity: string; unitPrice: string; discountAmount: string; taxAmount: string }> };
type PartyDraft = { kind: "PARTY"; name: string; isCustomer: boolean; isSupplier: boolean; phone: string | null; email: string | null; address: string | null };
type ProductDraft = { kind: "PRODUCT"; code: string; name: string; type: "GOODS" | "SERVICE"; unit: string; salePrice: string; purchasePrice: string | null; description: string | null };
type Draft = FinancialDraft | InvoiceDraft | PartyDraft | ProductDraft;
type WorkflowAction = "CREATE_PARTY" | "CREATE_PRODUCT" | "PARTY_ACCOUNT_LINK" | "RECEIPT" | "SUPPLIER_PAYMENT";
type WorkflowSeed = { partyId?: string; purpose?: "RECEIVABLE" | "PAYABLE" };
type NextStep = { label: string } & ({ href: string } | { action: WorkflowAction; seed: WorkflowSeed; prompt: string });
type Completion = { content: string; nextSteps?: NextStep[] };
type ChatMessage = Completion & { id: number; role: "user" | "assistant"; draft?: Draft; workflowAction?: WorkflowAction; seed?: WorkflowSeed; totals?: Record<string, string>; navigation?: { title: string; href: string; description: string } };
const field = "block w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const nextStepClass = "rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100";
const money = (value: string) => BigInt(value).toLocaleString("fa-IR");
const persianDate = (value: string) => new DateObject({ date: value, format: "YYYY-MM-DD", calendar: gregorian, locale: gregorianEn }).convert(persian, persianFa);
const kindLabel = (kind: Draft["kind"]) => kind === "INCOME" ? "درآمد" : kind === "EXPENSE" ? "هزینه" : kind === "INVOICE" ? "فاکتور فروش" : kind === "PARTY" ? "شخص" : "کالا یا خدمت";
const welcome: ChatMessage = { id: 0, role: "assistant", content: "سلام! من دستیار حسابا هستم. می‌توانید سؤال عمومی بپرسید، گزارش مالی بخواهید، یا با درخواست صریح پیش‌نویس درآمد، هزینه، فاکتور، شخص یا کالا بسازید." };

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

export function AssistantWorkspace({ years, canDraft, canLinkAccounts }: { years: Year[]; canDraft: boolean; canLinkAccounts: boolean }) {
  const [yearId, setYearId] = useState(years[0]?.id ?? ""), [message, setMessage] = useState(""), [messages, setMessages] = useState<ChatMessage[]>([welcome]);
  const [pending, setPending] = useState(false), [error, setError] = useState(""), [confirmation, setConfirming] = useState<{ id: number; draft: Draft } | null>(null);
  const nextId = useRef(1);
  const draftInFlight = useRef(false);
  const confirming = confirmation?.draft;
  function append(item: Omit<ChatMessage, "id">) {
    const id = nextId.current++;
    setMessages((list) => [...list, { ...item, id }]);
  }
  function complete(id: number, result: Completion) {
    setMessages((list) => list.map((item) => item.id === id ? { id, role: "assistant", ...result } : item));
  }
  async function send(event?: FormEvent<HTMLFormElement>, suggestion?: string) {
    event?.preventDefault(); const content = (suggestion ?? message).trim(); if (!content || pending) return;
    const history = messages.slice(-8).map(({ role, content: text }) => ({ role, content: text }));
    setError(""); setMessage(""); setPending(true); append({ role: "user", content });
    try {
      const response = await fetch("/api/ai/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: content, fiscalYearId: yearId || undefined, history }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || "پاسخ‌گویی دستیار انجام نشد.");
      if (body.kind === "workflow") { append({ role: "assistant", content: body.content, workflowAction: body.workflowAction as WorkflowAction }); return; }
      if (body.kind !== "draft") { append({ role: "assistant", content: body.content, ...(body.kind === "report" ? { totals: body.report?.totals } : {}), ...(body.navigation ? { navigation: body.navigation } : {}) }); return; }
      if (!canDraft) { append({ role: "assistant", content: "با نقش مشاهده‌گر امکان ساخت پیش‌نویس ندارید." }); return; }
      const draftRequest = body.scope === "MASTER_DATA" ? { message: content, scope: "MASTER_DATA" } : { message: content, fiscalYearId: yearId };
      const drafted = await fetch("/api/ai/draft", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draftRequest) });
      const draftBody = await drafted.json(); if (!drafted.ok) throw new Error(draftBody.error || "ساخت پیش‌نویس انجام نشد.");
      append({ role: "assistant", content: "پیش‌نویس پیشنهادی آماده است. پیش از ثبت، آن را بررسی کنید.", draft: draftBody.draft as Draft });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "ارتباط با دستیار برقرار نشد."); }
    finally { setPending(false); }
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
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"><header className="flex items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-l from-emerald-50 to-white px-5 py-5 sm:px-7"><div><p className="text-sm font-semibold text-emerald-700">دستیار حسابا</p><h2 className="mt-1 font-modam text-xl font-bold">گفت‌وگوی مالی شما</h2></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">محلی و امن</span></header>
      <div aria-live="polite" className="min-h-[430px] space-y-5 bg-slate-50/60 p-5 sm:p-7">{messages.map((item) => <article key={item.id} className={item.role === "user" ? "mr-auto max-w-[88%] rounded-2xl rounded-bl-md bg-emerald-700 px-4 py-3 text-sm leading-7 text-white" : "ml-auto max-w-[92%] rounded-2xl rounded-br-md border border-slate-200 bg-white px-4 py-3 text-sm leading-7 text-slate-800 shadow-sm"}><p>{item.content}</p>{item.totals && <ReportDetails totals={item.totals} />}{item.navigation && <Link href={item.navigation.href} className="mt-4 block rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 font-semibold text-emerald-900 hover:bg-emerald-100">رفتن به «{item.navigation.title}»<span className="mr-2 text-emerald-700">←</span><span className="mt-1 block text-xs font-normal leading-6 text-emerald-800">{item.navigation.description}</span></Link>}{item.draft && <DraftPreview draft={item.draft} onConfirm={() => { if (item.draft) setConfirming({ id: item.id, draft: item.draft }); }} />}
          {item.workflowAction && <WorkflowCard action={item.workflowAction} seed={item.seed} defaultFiscalYearId={yearId} canLinkAccounts={canLinkAccounts} onComplete={(result) => complete(item.id, result)} />}
          {item.nextSteps && <div className="mt-3 flex flex-wrap gap-2">
            {item.nextSteps.map((step) => "href" in step
              ? <Link key={step.label} href={step.href} className={nextStepClass}>{step.label}</Link>
              : <button key={step.label} type="button" className={nextStepClass} onClick={() => {
                setMessages((list) => list.map((entry) => entry.id === item.id ? { ...entry, nextSteps: entry.nextSteps?.filter((choice) => choice.label !== step.label) } : entry));
                append({ role: "assistant", content: step.prompt, workflowAction: step.action, seed: step.seed });
              }}>{step.label}</button>)}
          </div>}
        </article>)}{pending && <div role="status" className="ml-auto w-fit rounded-2xl rounded-br-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">دستیار در حال پاسخ‌گویی است…</div>}</div>
      <form onSubmit={(event) => void send(event)} className="border-t border-slate-100 bg-white p-4 sm:p-5"><div className="flex items-end gap-3"><textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={2} maxLength={1500} placeholder="پیامتان را بنویسید…" className={`${field} resize-none`} /><button disabled={pending || !message.trim()} className="rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">ارسال</button></div>{error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-700">{error}</p>}</form>
    </section>
    <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-modam text-lg font-bold">زمینه مالی</h2><label className="mt-5 block text-sm font-medium">سال مالی<select value={yearId} onChange={(event) => setYearId(event.target.value)} disabled={!years.length} className={`mt-2 ${field}`}>{years.length ? years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>) : <option>سال مالی باز ندارید</option>}</select></label><p className="mt-4 text-xs leading-6 text-slate-500">سال انتخابی فقط برای گزارش‌ها و پیش‌نویس مالی استفاده می‌شود.</p><div className="mt-5 space-y-2"><p className="text-sm font-semibold">پیشنهادهای سریع</p>{["سلام", "خلاصه عملکرد این سال را بگو", "سود و زیان این سال چقدر است؟", "تراز آزمایشی را نشان بده", "کدینگ حساب‌ها چیست و کجاست؟", "یک مشتری جدید ثبت کن", "یک کالای جدید ثبت کن", "یک پیش‌نویس درآمد بساز", "یک پیش‌نویس هزینه بساز", "می‌خواهم فاکتور فروش بسازم", "دریافت از مشتری را از کجا ثبت کنم؟", "پرداخت به تأمین‌کننده کجاست؟", "چگونه سال مالی را ببندم؟"].map((item) => <button key={item} type="button" disabled={pending} onClick={() => void send(undefined, item)} className="block w-full rounded-xl bg-slate-50 px-3 py-2.5 text-right text-sm text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 disabled:opacity-50">{item}</button>)}</div></aside>
    {confirming && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4" role="dialog" aria-modal="true" aria-labelledby="ai-confirm-title"><div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"><h2 id="ai-confirm-title" className="font-modam text-xl font-bold">ثبت پیش‌نویس پیشنهادی</h2><p className="mt-3 text-sm leading-7 text-slate-600">{confirming.kind === "PARTY" || confirming.kind === "PRODUCT" ? `این اقدام ${kindLabel(confirming.kind)} را ثبت می‌کند.` : `این اقدام یک پیش‌نویس ${kindLabel(confirming.kind)} ایجاد می‌کند. ثبت نهایی عملیات مالی جداگانه است.`}</p><div className="mt-6 flex flex-wrap gap-3"><button type="button" disabled={pending} onClick={() => void confirmDraft()} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{pending ? "در حال ثبت…" : confirming.kind === "PARTY" || confirming.kind === "PRODUCT" ? "تأیید و ثبت" : "تأیید و ثبت پیش‌نویس"}</button><button type="button" disabled={pending} onClick={() => setConfirming(null)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">انصراف</button></div></div></div>}
  </div>;
}
function ReportDetails({ totals }: { totals: Record<string, string> }) { return <dl className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">{Object.entries(totals).map(([key, value]) => <div key={key} className="flex justify-between gap-3"><dt>{key === "revenue" ? "درآمد" : key === "expenses" ? "هزینه" : key === "profit" ? "سود/زیان" : key === "debit" ? "بدهکار" : key === "credit" ? "بستانکار" : key}</dt><dd className="font-semibold">{money(value)} ریال</dd></div>)}</dl>; }
function DraftPreview({ draft, onConfirm }: { draft: Draft; onConfirm: () => void }) { const date = "date" in draft ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${draft.date}T00:00:00.000Z`)) : null; return <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm leading-7 text-emerald-950"><p className="font-semibold">پیشنهاد: {kindLabel(draft.kind)}</p>{date && <p>تاریخ: {date}</p>}{draft.kind === "PARTY" ? <><p>نام: {draft.name}</p><p>نقش: {[draft.isCustomer && "مشتری", draft.isSupplier && "تأمین‌کننده"].filter(Boolean).join(" و ")}</p>{draft.phone && <p>تلفن: {draft.phone}</p>}{draft.email && <p>ایمیل: {draft.email}</p>}</> : draft.kind === "PRODUCT" ? <><p>کد: {draft.code}</p><p>نام: {draft.name}</p><p>نوع: {draft.type === "GOODS" ? "کالا" : "خدمت"}</p><p>واحد: {draft.unit}</p><p>قیمت فروش: {money(draft.salePrice)} ریال</p></> : draft.kind === "INVOICE" ? <><p>تعداد اقلام: {draft.lines.length}</p><p>شرح: {draft.description || "—"}</p></> : <><p>مبلغ: {money(draft.amount)} ریال</p><p>شرح: {draft.description}</p></>}<button type="button" onClick={onConfirm} className="mt-4 w-full rounded-lg border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-white">بررسی و تأیید ثبت پیش‌نویس</button></div>; }

type WorkflowField = { name: string; label: string; required: boolean; allowAgentChoice: boolean; options: Array<{ value: string; label: string; description?: string }> };
type Workflow = { action: WorkflowAction; title: string; description: string; fields: WorkflowField[]; next: string };

function WorkflowCard({ action, seed, defaultFiscalYearId, canLinkAccounts, onComplete }: {
  action: WorkflowAction; seed?: WorkflowSeed; defaultFiscalYearId: string;
  canLinkAccounts: boolean; onComplete: (result: Completion) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => ({
    date: new Date().toISOString().slice(0, 10),
    fiscalYearId: action === "RECEIPT" || action === "SUPPLIER_PAYMENT" ? defaultFiscalYearId : "",
    partyId: seed?.partyId ?? "",
    purpose: seed?.purpose ?? "",
  }));
  const [workflow, setWorkflow] = useState<Workflow | null>(null), [error, setError] = useState(""), [loading, setLoading] = useState(true), [review, setReview] = useState(false), [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const paymentRequestKeys = useRef(new Map<string, string>());
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/ai/workflows", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, fiscalYearId: values.fiscalYearId || undefined, partyId: values.partyId || undefined, purpose: values.purpose || undefined }) })
      .then(async (response) => { const body = await response.json(); if (!response.ok) throw new Error(body.error || "دریافت گزینه‌ها انجام نشد."); if (!cancelled) setWorkflow(body.workflow as Workflow); })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "دریافت گزینه‌ها انجام نشد."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [action, values.fiscalYearId, values.partyId, values.purpose]);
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
  function agentChoice(field: WorkflowField) {
    if (field.options.length !== 1) { setError("برای انتخاب توسط دستیار، نام یا شرح دقیق را در پیام بنویسید؛ انتخاب خودکار حساب یا شخص از میان چند گزینه امن نیست."); return; }
    choose(field.name, field.options[0].value);
  }
  const requiresAllocation = action === "RECEIPT";
  const moneyFieldsValid = action === "CREATE_PRODUCT" ? /^\d+$/.test(values.salePrice || "") && (!values.purchasePrice || /^\d+$/.test(values.purchasePrice)) : action === "CREATE_PARTY" || action === "PARTY_ACCOUNT_LINK" || /^\d+$/.test(values.amount || "");
  const isFinancialWorkflow = action === "RECEIPT" || action === "SUPPLIER_PAYMENT";
  const usesOptions = (name: string) => action !== "CREATE_PARTY" && action !== "CREATE_PRODUCT" || ["role", "type"].includes(name);
  const required = !loading && workflow?.fields.filter((field) => field.required).every((field) =>
    usesOptions(field.name) ? field.options.some((option) => option.value === values[field.name]) : Boolean(values[field.name]?.trim())
  ) && (!requiresAllocation || Boolean(values.allocations)) && moneyFieldsValid;
  async function execute() {
    if (!review || !required || inFlight.current) return;
    inFlight.current = true;
    setSaving(true); setError("");
    try {
      let requestKey: string | undefined;
      if (isFinancialWorkflow) {
        const fingerprint = JSON.stringify([values.fiscalYearId, values.partyId, values.date, values.amount, values.method, values.settlementAccountId, values.description || null, values.allocations || null]);
        requestKey = paymentRequestKeys.current.get(fingerprint) ?? crypto.randomUUID();
        paymentRequestKeys.current.set(fingerprint, requestKey);
      }
      const url = action === "CREATE_PARTY" ? "/api/parties" : action === "CREATE_PRODUCT" ? "/api/products" : action === "PARTY_ACCOUNT_LINK" ? `/api/parties/${values.partyId}/accounts` : action === "RECEIPT" ? "/api/receipts" : "/api/supplier-payments";
      const payload = action === "CREATE_PARTY" ? { name: values.name, isCustomer: values.role === "CUSTOMER" || values.role === "BOTH", isSupplier: values.role === "SUPPLIER" || values.role === "BOTH", phone: values.phone || null, email: values.email || null, address: values.address || null } : action === "CREATE_PRODUCT" ? { code: values.code, name: values.name, type: values.type, unit: values.unit, salePrice: values.salePrice, purchasePrice: values.purchasePrice || null, description: values.description || null } : action === "PARTY_ACCOUNT_LINK" ? { purpose: values.purpose, accountId: values.accountId } : action === "RECEIPT" ? { requestKey, fiscalYearId: values.fiscalYearId, partyId: values.partyId, date: values.date, amount: values.amount, method: values.method, settlementAccountId: values.settlementAccountId, description: values.description || null, allocations: [{ invoiceId: values.allocations, amount: values.amount }] } : { requestKey, fiscalYearId: values.fiscalYearId, partyId: values.partyId, date: values.date, amount: values.amount, method: values.method, settlementAccountId: values.settlementAccountId, description: values.description || null };
      const response = await fetch(url, { method: action === "PARTY_ACCOUNT_LINK" ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || "ثبت عملیات انجام نشد.");
      if (action === "CREATE_PARTY") onComplete(partyCompletion(body.party, canLinkAccounts));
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
  return <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-slate-800"><div><p className="font-bold text-emerald-950">{workflow?.title || "آماده‌سازی فرم"}</p><p className="mt-1 text-xs leading-6 text-slate-600">{workflow?.description || "در حال دریافت گزینه‌های مجاز…"}</p></div>{loading ? <p className="mt-4 text-sm text-slate-600">در حال دریافت گزینه‌ها…</p> : workflow && <fieldset disabled={saving} className="mt-4 grid gap-3">{workflow.fields.map((field) => <label key={field.name} className="block text-sm font-semibold text-slate-700">{field.label}{usesOptions(field.name) ? <div className="mt-1 flex gap-2"><select disabled={!field.options.length} value={values[field.name] || ""} onChange={(event) => choose(field.name, event.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"><option value="">{field.options.length ? "انتخاب کنید…" : "گزینه‌ای در دسترس نیست"}</option>{field.options.map((item) => <option key={item.value} value={item.value}>{item.label}{item.description ? ` — ${item.description}` : ""}</option>)}</select>{field.allowAgentChoice && field.options.length > 0 && <button type="button" onClick={() => agentChoice(field)} className="shrink-0 rounded-xl border border-emerald-300 bg-white px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100">انتخاب توسط دستیار</button>}</div> : <input value={values[field.name] || ""} onChange={(event) => choose(field.name, (field.name === "salePrice" || field.name === "purchasePrice") ? event.target.value.replace(/\D/g, "") : event.target.value)} maxLength={field.name === "address" || field.name === "description" ? 1000 : 150} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal" />}</label>)}{isFinancialWorkflow && <><label className="text-sm font-semibold text-slate-700">مبلغ (ریال)<input inputMode="numeric" value={values.amount || ""} onChange={(event) => choose("amount", event.target.value.replace(/\D/g, ""))} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal" placeholder="مثلاً 1500000" /></label><div className="text-sm font-semibold text-slate-700">تاریخ شمسی<DatePicker value={values.date ? persianDate(values.date) : null} onChange={(value) => { if (value?.isValid) choose("date", new DateObject(value).convert(gregorian, gregorianEn).format("YYYY-MM-DD")); }} calendar={persian} locale={persianFa} format="YYYY/MM/DD" inputClass="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal" containerClassName="w-full" editable={false} placeholder="انتخاب تاریخ شمسی" /></div><label className="text-sm font-semibold text-slate-700">شرح (اختیاری)<input value={values.description || ""} onChange={(event) => choose("description", event.target.value)} maxLength={500} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal" /></label></>}<div className="mt-2">{review ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="text-xs leading-6 text-amber-950">اطلاعات انتخاب‌شده بررسی شد. با تأیید نهایی، عملیات در حسابداری ثبت می‌شود و قابل بازگشت خودکار نیست.</p><div className="mt-3 flex gap-2"><button type="button" disabled={saving || !required} onClick={() => void execute()} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? "در حال ثبت…" : "تأیید نهایی و ثبت"}</button><button type="button" disabled={saving} onClick={() => setReview(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold">بازگشت</button></div></div> : <button type="button" disabled={!required} onClick={() => setReview(true)} className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">بررسی عملیات</button>}</div></fieldset>}{error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-xs leading-6 text-red-700">{error}</p>}</div>;
}
