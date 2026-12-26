import { operationFrom, operationSeed, requiresAdmin, operationLabels } from "@/lib/assistant-operations";
import { detectEntry, extractEntry, entryActions, normalizeEntry } from "@/lib/assistant-entry";
import { z } from "zod";
import { runAiReadTool } from "@/lib/ai-read-tools";
import { requestOllamaJson, requestOllamaText, streamOllamaText } from "@/lib/ollama";
import { organizationContext, organizationContextError } from "@/lib/organization-context";
import { assistantCapabilityContext, assistantNavigation } from "@/lib/assistant-capabilities";

const options = { headers: { "Cache-Control": "private, no-store" } };
const historyItem = z.strictObject({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1_000) });
const inputSchema = z.strictObject({ message: z.string().trim().min(1).max(1_500), interactive: z.boolean().optional(), fiscalYearId: z.string().cuid().optional(), history: z.array(historyItem).max(8).default([]) });
const greeting = /^(?:سلام(?: علیکم)?|درود|hello|hi)[!؟?.،\s]*$/i;
const draftRequest = /(?:^|\s)(?:یک\s+)?(?:پیش[\s‌]*نویس).{0,80}(?:بساز|آماده کن|ایجاد کن)|(?:بساز|ایجاد کن|آماده کن).{0,80}(?:پیش[\s‌]*نویس|فاکتور|درآمد|هزینه)|(?:ثبت|صدور).{0,80}(?:فاکتور|درآمد|هزینه)|(?:فاکتور|درآمد|هزینه).{0,80}(?:را\s+)?(?:ثبت|بساز|ایجاد کن|صادر کن)/u;
const masterDataDraftRequest = /(?:مشتری|تأمین(?:‌|\s)?کننده|تامین(?:‌|\s)?کننده|شخص|کالا|محصول|خدمت).{0,80}(?:ثبت کن|بساز|ایجاد کن)|(?:ثبت کن|بساز|ایجاد کن).{0,80}(?:مشتری|تأمین(?:‌|\s)?کننده|تامین(?:‌|\s)?کننده|شخص|کالا|محصول|خدمت)/u;
const receiptWorkflowRequest = /(?:ثبت کن|بزن|ایجاد کن).{0,80}(?:دریافت|وصول)|(?:دریافت|وصول).{0,80}(?:را\s+)?(?:ثبت کن|بزن|ایجاد کن)/u;
const supplierPaymentWorkflowRequest = /(?:ثبت کن|بزن|ایجاد کن).{0,80}(?:پرداخت.{0,40}(?:تأمین|تامین)|پرداختنی)|(?:پرداخت.{0,40}(?:تأمین|تامین)|پرداختنی).{0,80}(?:را\s+)?(?:ثبت کن|بزن|ایجاد کن)/u;
const partyAccountWorkflowRequest = /(?:وصل کن|اتصال بده|تعریف کن|تنظیم کن).{0,80}(?:حساب دریافتنی|حساب پرداختنی)|(?:حساب دریافتنی|حساب پرداختنی).{0,80}(?:را\s+)?(?:وصل کن|اتصال بده|تعریف کن|تنظیم کن)/u;
const blankPartyCreateRequest = /^(?:یک\s+)?(?:مشتری|تأمین(?:‌|\s)?کننده|تامین(?:‌|\s)?کننده|شخص)(?:\s+جدید)?\s+(?:ثبت کن|بساز|ایجاد کن)[.!؟?\s]*$/u;
const blankProductCreateRequest = /^(?:یک\s+)?(?:کالا|محصول|خدمت)(?:\s+جدید)?\s+(?:ثبت کن|بساز|ایجاد کن)[.!؟?\s]*$/u;
const guideQuestion = /[؟?]|(?:چطور|چگونه|کجا|چیست|چه\s+طور|می\s*توانم|میتوانم)/u;
const financialSummary = /(خلاصه|عملکرد|سود|زیان|درآمد|هزینه)/u;
const trialBalance = /(تراز آزمایشی|تراز)/u;

const proposedEntry = z.strictObject({
  action: z.enum([...entryActions,"UNKNOWN"]),
  subject: z.string().max(150),
});

async function classifyEntry(message: string) {
  const result = await requestOllamaJson([
    {role:"system",content:"فقط نیت ثبت عملیات را دسته‌بندی کن. INCOME درآمد کسب‌وکار، EXPENSE هزینه، RECEIPT دریافت بدهی مشتری، SUPPLIER_PAYMENT پرداخت به تامین‌کننده، CREATE_PARTY شخص و CREATE_PRODUCT کالا یا خدمت است. برای پرسش، گزارش، ابهام و سایر موارد UNKNOWN بده. در subject فقط نام یا شرح کوتاه را عیناً از متن کپی کن، بدون مبلغ یا دستور. اگر معلوم نیست رشته خالی بده."},
    {role:"user",content:message},
  ],z.toJSONSchema(proposedEntry));
  if (!result.ok) return null;
  const parsed = proposedEntry.safeParse(result.value);
  if (!parsed.success || parsed.data.action === "UNKNOWN") return null;
  const {action,subject} = parsed.data;
  const seed = extractEntry(action,message);
  const fragment = normalizeEntry(subject);
  if (fragment && normalizeEntry(message).includes(fragment) && seed.fields) {
    if (action === "RECEIPT" || action === "SUPPLIER_PAYMENT") seed.partyQuery ||= fragment;
    else if (action === "INCOME" || action === "EXPENSE") seed.fields.description ||= fragment;
    else seed.fields.name = fragment;
  }
  return { action, seed };
}

function formattedAmount(value: string) { return `${BigInt(value).toLocaleString("fa-IR")} ریال`; }

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return Response.json({ error: "مبدأ درخواست معتبر نیست." }, { ...options, status: 403 });
  const context = await organizationContext(request, 403).catch((error: unknown) => error instanceof Error ? error : new Error("Organization resolution failed"));
  if (context instanceof Error) return organizationContextError(context) ?? Response.json({ error: "دریافت سازمان انجام نشد." }, { ...options, status: 500 });
  const input = inputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "پیام دستیار معتبر نیست." }, { ...options, status: 400 });
  const message = input.data.message.replace(/ي/g,"ی").replace(/ك/g,"ک");
  const explaining = /چیست|چیه|تعریف|توضیح|چطور|چگونه|کجاست|راهنمای|فرق|تفاوت|یعنی چه/u.test(message);
  const wantsTrial = !explaining && trialBalance.test(message);
  const wantsProfit = !explaining && /سود\s*(?:و|یا)\s*زیان|صورت سود/u.test(message);
  const wantsSummary = !explaining && financialSummary.test(message);
  const navigation = assistantNavigation(message);
  if (input.data.interactive && /سال مالی/.test(message) && /ببند|انتقال مانده|اختتامیه|بستن/.test(message)) {
    return Response.json({kind:"message",content:"بستن سال مالی به بررسی اسناد و تأیید مدیر نیاز دارد. در صفحهٔ سال مالی پیش‌نمایش انتقال را بررسی کنید.",navigation:{title:"مدیریت سال مالی",href:"/dashboard/fiscal-years",description:"بررسی پیش‌نویس‌ها و اختتامیه"}},options);
  }
  const operation = input.data.interactive && !guideQuestion.test(message) ? operationFrom(message) : null;
  if (operation) {
    if (context.role==="VIEWER" || (requiresAdmin(operation) && context.role!=="ADMIN")) {
      return Response.json({kind:"message",content:"نقش شما اجازهٔ انجام این عملیات را ندارد."},options);
    }
    return Response.json({kind:"workflow", workflowAction:operation, seed:operationSeed(operation,message),
      content:operationLabels[operation]+" · اطلاعات را بررسی و تکمیل کنید."},options);
  }
  if (navigation?.href === "/dashboard/purchase-invoices") {
    return Response.json({ kind: "message", content: "برای خرید، تأمین‌کننده و اقلام را در صفحه خرید انتخاب کنید. ثبت نهایی بدهی پس از بازبینی جداگانه انجام می‌شود.", navigation: { title: navigation.title, href: navigation.href, description: navigation.description } }, options);
  }
  if (input.data.interactive && /(?:ثبت نکن|نساز|نمی[‌ ]?خوا[هم]|حذف کن|ویرایش کن)/.test(message)) return Response.json({kind:"message",content:"عملیاتی انجام نشد. برای ویرایش یا حذف از صفحهٔ مربوط استفاده کنید."},options);
  const interactive = input.data.interactive && !guideQuestion.test(message) && !partyAccountWorkflowRequest.test(message);
  const detected = interactive ? detectEntry(message) : null;
  const suggestion = interactive && !detected && context.role !== "VIEWER" &&
    !/فاکتور|راهنما|لغو|گزارش|نکن|نمی‌?خوا|حساب|کاربر|سند|سال مالی/.test(message) &&
    /بپرداز|بدهی|واریز کردم|گرفتم|خریدم|فروختم|خرج شد|ثبتش کن|اضافه کن|تعریف کن|پرداختم|یادداشت کن/.test(message)
    ? await classifyEntry(message) : null;
  const action = detected ?? suggestion?.action;
  if (action) {
    if (context.role === "VIEWER") return Response.json({ kind:"message", content:"نقش مشاهده‌گر اجازهٔ ثبت ندارد." },options);
    if (!input.data.fiscalYearId && action !== "CREATE_PARTY" && action !== "CREATE_PRODUCT") {
      return Response.json({kind:"message", content:"برای عملیات مالی ابتدا یک سال مالی باز ایجاد کنید."},options);
    }
    return Response.json({kind:"workflow", workflowAction:action, seed:suggestion?.seed ?? extractEntry(action,message),
      content:suggestion ? "برداشت پیشنهادی مدل را بررسی کنید. اگر نوع عملیات درست نیست، درخواست را لغو کنید." : "اطلاعات را بررسی کنید و موارد باقی‌مانده را تکمیل کنید."},options);
  }
  if (greeting.test(message)) return Response.json({ kind: "message", content: "سلام! من دستیار حسابا هستم. می‌توانم درباره همه بخش‌های برنامه راهنمایی کنم، گزارش‌های مالی را بررسی کنم یا با درخواست صریح شما پیش‌نویس آماده کنم. چه کاری دارید؟" }, options);
  if (!guideQuestion.test(message) && (blankPartyCreateRequest.test(message) || blankProductCreateRequest.test(message))) {
    if (context.role === "VIEWER") return Response.json({ kind: "message", content: "با نقش مشاهده‌گر امکان ثبت اطلاعات ندارید." }, options);
    const workflowAction = blankPartyCreateRequest.test(message) ? "CREATE_PARTY" : "CREATE_PRODUCT";
    return Response.json({ kind: "workflow", workflowAction, content: workflowAction === "CREATE_PARTY" ? "برای ثبت شخص، اطلاعات زیر را تکمیل کنید یا مشخصات را در یک پیام بنویسید تا دستیار پیشنهاد بدهد." : "برای ثبت کالا یا خدمت، اطلاعات زیر را تکمیل کنید یا مشخصات را در یک پیام بنویسید تا دستیار پیشنهاد بدهد." }, options);
  }
  if (!guideQuestion.test(message) && (receiptWorkflowRequest.test(message) || supplierPaymentWorkflowRequest.test(message) || partyAccountWorkflowRequest.test(message))) {
    if (context.role === "VIEWER") return Response.json({ kind: "message", content: "با نقش مشاهده‌گر امکان ثبت عملیات ندارید؛ اما می‌توانید گزارش‌ها را بررسی کنید." }, options);
    if (partyAccountWorkflowRequest.test(message) && context.role !== "ADMIN") return Response.json({kind:"message",content:"اتصال حساب در اختیار مدیر سازمان است."},options);
    const workflowAction = receiptWorkflowRequest.test(message) ? "RECEIPT" : supplierPaymentWorkflowRequest.test(message) ? "SUPPLIER_PAYMENT" : "PARTY_ACCOUNT_LINK";
    return Response.json({ kind: "workflow", workflowAction, content: workflowAction === "RECEIPT" ? "برای ثبت دریافت، اطلاعات زیر را انتخاب کنید. پس از بازبینی، ثبت را جداگانه تأیید می‌کنید." : workflowAction === "SUPPLIER_PAYMENT" ? "برای ثبت پرداخت تأمین‌کننده، اطلاعات زیر را انتخاب کنید. پس از بازبینی، ثبت را جداگانه تأیید می‌کنید." : "برای اتصال حساب دریافتنی یا پرداختنی، اطلاعات زیر را انتخاب کنید. این تغییر فقط پس از تأیید مدیر ثبت می‌شود." }, options);
  }
  if (masterDataDraftRequest.test(message) && !guideQuestion.test(message)) {
    if (context.role === "VIEWER") return Response.json({ kind: "message", content: "با نقش مشاهده‌گر امکان ساخت پیش‌نویس ندارید؛ اما می‌توانید گزارش‌ها را بررسی کنید." }, options);
    return Response.json({ kind: "draft", scope: "MASTER_DATA", content: "در حال آماده‌سازی پیش‌نویس اطلاعات پایه هستم. پیش از ثبت، آن را به شما نشان می‌دهم." }, options);
  }
  // Questions such as "فاکتور چیست؟" must remain a guide request. A draft
  // is possible only after an explicit command that names an action.
  if (draftRequest.test(message) && !guideQuestion.test(message)) {
    if (context.role === "VIEWER") return Response.json({ kind: "message", content: "با نقش مشاهده‌گر امکان ساخت پیش‌نویس ندارید؛ اما می‌توانید گزارش‌ها را بررسی کنید." }, options);
    if (!input.data.fiscalYearId) return Response.json({ kind: "message", content: "برای آماده‌کردن پیش‌نویس، ابتدا یک سال مالی باز را انتخاب کنید." }, options);
    return Response.json({ kind: "draft", content: "در حال آماده‌سازی پیش‌نویس پیشنهادی هستم. پیش از ثبت، آن را به شما نشان می‌دهم." }, options);
  }
  const ranking = !explaining && /بدهکار|طلبکار|بستانکار|بیشترین بدهی|بیشترین طلب/.test(message) && !wantsTrial;
  const period = /ماه (?:قبل|پیش|گذشته)/.test(message) ? "previous_month" : /این ماه|ماه جاری/.test(message) ? "month" : message.includes("امروز")?"today":undefined;
  const dateLabel = (range:{from:string;to:string}) => {
    const format = (iso:string)=>new Intl.DateTimeFormat("fa-IR",{timeZone:"UTC"}).format(new Date(iso));
    return period ? " · "+format(range.from)+" تا "+format(range.to) : "";
  };
  if ((ranking || wantsSummary || wantsTrial || wantsProfit) && !input.data.fiscalYearId) return Response.json({ kind: "message", content: "برای پاسخ مالی دقیق، یک سال مالی را انتخاب کنید." }, options);
  try {
    if (ranking && input.data.fiscalYearId) {
      const payable=/طلبکار|بستانکار|بیشترین بدهی به/.test(message);
      const report=await runAiReadTool(context,{tool:"party_ranking",fiscalYearId:input.data.fiscalYearId,purpose:payable?"PAYABLE":"RECEIVABLE"});
      if(!report || report.tool!=="party_ranking") return Response.json({error:"سال مالی پیدا نشد."},{...options,status:404});
      const title=payable?"طلبکاران":"بدهکاران";
      const heading=title+" · کل سال مالی «"+report.fiscalYear.name+"»";
      const details=report.rows.map((r,i)=>(i+1).toLocaleString("fa-IR")+" · "+r.name+" ("+r.code+") · "+formattedAmount(r.balance));
      const content=report.count ? [heading,"جمع "+report.count.toLocaleString("fa-IR")+" نفر · "+formattedAmount(report.total),...details,report.count>10?"۱۰ ماندهٔ بزرگ‌تر نمایش داده شده‌اند.":""].join("\n") : heading+" · ماندهٔ مثبتی وجود ندارد.";
      return Response.json({kind:"report",content,report,navigation:{title:"مانده اشخاص",href:"/dashboard/reports/party-balances",description:"جزئیات حساب‌های دریافتنی و پرداختنی"}},options);
    }
    if (wantsTrial && input.data.fiscalYearId) {
      const report = await runAiReadTool(context, { tool: "trial_balance", fiscalYearId: input.data.fiscalYearId, period });
      if (!report || report.tool !== "trial_balance") return Response.json({ error: "سال مالی پیدا نشد." }, { ...options, status: 404 });
      return Response.json({ kind: "report", content: `تراز آزمایشی «${report.fiscalYear.name}»${dateLabel(report.range)} آماده است: جمع بدهکار ${formattedAmount(report.totals.debit)} و جمع بستانکار ${formattedAmount(report.totals.credit)} است.${report.truncated ? " نمایش ردیف‌ها در گزارش کامل محدود شده است." : ""}`, report }, options);
    }
    if (wantsProfit && input.data.fiscalYearId) {
      const report = await runAiReadTool(context, { tool: "profit_loss", fiscalYearId: input.data.fiscalYearId, period });
      if (!report || report.tool !== "profit_loss") return Response.json({ error: "سال مالی پیدا نشد." }, { ...options, status: 404 });
      return Response.json({ kind: "report", content: `سود و زیان «${report.fiscalYear.name}»${dateLabel(report.range)} بر اساس اسناد نهایی، به ریال`, report }, options);
    }
    if (wantsSummary && input.data.fiscalYearId) {
      const report = await runAiReadTool(context, { tool: "financial_summary", fiscalYearId: input.data.fiscalYearId, period });
      if (!report || report.tool !== "financial_summary") return Response.json({ error: "سال مالی پیدا نشد." }, { ...options, status: 404 });
      return Response.json({ kind: "report", content: `خلاصه «${report.fiscalYear.name}»${dateLabel(report.range)}: درآمد ${formattedAmount(report.revenue)}، هزینه ${formattedAmount(report.expenses)} و سود یا زیان ${formattedAmount(report.profit)} است. ${report.postedCount.toLocaleString("fa-IR")} سند نهایی و ${report.draftCount.toLocaleString("fa-IR")} پیش‌نویس دارید.`, report: { ...report, totals: { revenue: report.revenue, expenses: report.expenses, profit: report.profit } } }, options);
    }
    const messages: Parameters<typeof requestOllamaText>[0] = [
      { role: "system", content: `دستیار فارسی حسابا هستی. کوتاه و دقیق، با متن ساده پاسخ بده. نقش کاربر ${context.role} است. مشاهده‌گر فقط اجازه خواندن دارد. هرگز عدد مالی حدس نزن یا ادعای ثبت عملیات نکن. ثبت نیاز به تأیید جدا دارد. برای راهنمایی فقط از این قابلیت‌ها استفاده کن:
${assistantCapabilityContext(message)}` },
      ...input.data.history.slice(-4).map(turn => ({ ...turn, content: turn.content.slice(0, 400) })),
      { role: "user", content: message },
    ];
    const link = navigation ? { title: navigation.title, href: navigation.href, description: navigation.description } : undefined;
    function unavailable() {
      if (link) return Response.json({ kind: "message", content: "مدل محلی پاسخ نداد. راهنمای حسابا · " + link.description, navigation: link }, options);
      return Response.json({ error: "ارتباط با Ollama برقرار نشد. گزارش‌های مالی همچنان در دسترس‌اند." }, { ...options, status: 503 });
    }
    if (request.headers.get("accept") === "application/x-ndjson") {
      const stream = await streamOllamaText(messages, request.signal, link);
      return stream ? new Response(stream, { headers: { ...options.headers, "Content-Type": "application/x-ndjson; charset=utf-8" } }) : unavailable();
    }
    const response = await requestOllamaText(messages);
    if (!response.ok) return unavailable();
    return Response.json({ kind: "message", content: response.value, navigation: link }, options);
  } catch (error) {
    const contextError = organizationContextError(error);
    if (contextError) return contextError;
    console.error("AI chat failed", error);
    return Response.json({ error: "پاسخ‌گویی دستیار انجام نشد." }, { ...options, status: 500 });
  }
}
