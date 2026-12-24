import { z } from "zod";
import { runAiReadTool } from "@/lib/ai-read-tools";
import { requestOllamaText } from "@/lib/ollama";
import { organizationContext, organizationContextError } from "@/lib/organization-context";
import { assistantCapabilityContext, assistantNavigation } from "@/lib/assistant-capabilities";

const options = { headers: { "Cache-Control": "private, no-store" } };
const historyItem = z.strictObject({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1_000) });
const inputSchema = z.strictObject({ message: z.string().trim().min(1).max(1_500), fiscalYearId: z.string().cuid().optional(), history: z.array(historyItem).max(8).default([]) });
const greeting = /^(?:سلام(?: علیکم)?|درود|hello|hi)[!؟?.،\s]*$/i;
const draftRequest = /(?:^|\s)(?:یک\s+)?(?:پیش\s*نویس|پیشنویس).{0,80}(?:بساز|آماده کن|ایجاد کن)|(?:بساز|ایجاد کن|آماده کن).{0,80}(?:پیش\s*نویس|پیشنویس|فاکتور|درآمد|هزینه)|(?:ثبت|صدور).{0,80}(?:فاکتور|درآمد|هزینه)|(?:فاکتور|درآمد|هزینه).{0,80}(?:را\s+)?(?:ثبت|بساز|ایجاد کن|صادر کن)/u;
const masterDataDraftRequest = /(?:مشتری|تأمین(?:‌|\s)?کننده|تامین(?:‌|\s)?کننده|شخص|کالا|محصول|خدمت).{0,80}(?:ثبت کن|بساز|ایجاد کن)|(?:ثبت کن|بساز|ایجاد کن).{0,80}(?:مشتری|تأمین(?:‌|\s)?کننده|تامین(?:‌|\s)?کننده|شخص|کالا|محصول|خدمت)/u;
const receiptWorkflowRequest = /(?:ثبت کن|بزن|ایجاد کن).{0,80}(?:دریافت|وصول)|(?:دریافت|وصول).{0,80}(?:را\s+)?(?:ثبت کن|بزن|ایجاد کن)/u;
const supplierPaymentWorkflowRequest = /(?:ثبت کن|بزن|ایجاد کن).{0,80}(?:پرداخت.{0,40}(?:تأمین|تامین)|پرداختنی)|(?:پرداخت.{0,40}(?:تأمین|تامین)|پرداختنی).{0,80}(?:را\s+)?(?:ثبت کن|بزن|ایجاد کن)/u;
const partyAccountWorkflowRequest = /(?:وصل کن|اتصال بده|تعریف کن|تنظیم کن).{0,80}(?:حساب دریافتنی|حساب پرداختنی)|(?:حساب دریافتنی|حساب پرداختنی).{0,80}(?:را\s+)?(?:وصل کن|اتصال بده|تعریف کن|تنظیم کن)/u;
const blankPartyCreateRequest = /^(?:یک\s+)?(?:مشتری|تأمین(?:‌|\s)?کننده|تامین(?:‌|\s)?کننده|شخص)(?:\s+جدید)?\s+(?:ثبت کن|بساز|ایجاد کن)[.!؟?\s]*$/u;
const blankProductCreateRequest = /^(?:یک\s+)?(?:کالا|محصول|خدمت)(?:\s+جدید)?\s+(?:ثبت کن|بساز|ایجاد کن)[.!؟?\s]*$/u;
const guideQuestion = /[؟?]|(?:چطور|چگونه|کجا|چیست|چه\s+طور|می\s*توانم|میتوانم)/u;
const financialSummary = /(خلاصه|عملکرد|سود|زیان|درآمد|هزینه)/u;
const trialBalance = /(تراز آزمایشی|تراز)/u;

function formattedAmount(value: string) { return `${BigInt(value).toLocaleString("fa-IR")} ریال`; }

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return Response.json({ error: "مبدأ درخواست معتبر نیست." }, { ...options, status: 403 });
  const context = await organizationContext(request, 403).catch((error: unknown) => error instanceof Error ? error : new Error("Organization resolution failed"));
  if (context instanceof Error) return organizationContextError(context) ?? Response.json({ error: "دریافت سازمان انجام نشد." }, { ...options, status: 500 });
  const input = inputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "پیام دستیار معتبر نیست." }, { ...options, status: 400 });
  const message = input.data.message;
  const navigation = assistantNavigation(message);
  if (navigation?.href === "/dashboard/purchase-invoices") {
    return Response.json({ kind: "message", content: "برای خرید، تأمین‌کننده و اقلام را در صفحه خرید انتخاب کنید. ثبت نهایی بدهی پس از بازبینی جداگانه انجام می‌شود.", navigation: { title: navigation.title, href: navigation.href, description: navigation.description } }, options);
  }
  if (greeting.test(message)) return Response.json({ kind: "message", content: "سلام! من دستیار حسابا هستم. می‌توانم درباره همه بخش‌های برنامه راهنمایی کنم، گزارش‌های مالی را بررسی کنم یا با درخواست صریح شما پیش‌نویس آماده کنم. چه کاری دارید؟" }, options);
  if (!guideQuestion.test(message) && (blankPartyCreateRequest.test(message) || blankProductCreateRequest.test(message))) {
    if (context.role === "VIEWER") return Response.json({ kind: "message", content: "با نقش مشاهده‌گر امکان ثبت اطلاعات ندارید." }, options);
    const workflowAction = blankPartyCreateRequest.test(message) ? "CREATE_PARTY" : "CREATE_PRODUCT";
    return Response.json({ kind: "workflow", workflowAction, content: workflowAction === "CREATE_PARTY" ? "برای ثبت شخص، اطلاعات زیر را تکمیل کنید یا مشخصات را در یک پیام بنویسید تا دستیار پیشنهاد بدهد." : "برای ثبت کالا یا خدمت، اطلاعات زیر را تکمیل کنید یا مشخصات را در یک پیام بنویسید تا دستیار پیشنهاد بدهد." }, options);
  }
  if (!guideQuestion.test(message) && (receiptWorkflowRequest.test(message) || supplierPaymentWorkflowRequest.test(message) || partyAccountWorkflowRequest.test(message))) {
    if (context.role === "VIEWER") return Response.json({ kind: "message", content: "با نقش مشاهده‌گر امکان ثبت عملیات ندارید؛ اما می‌توانید گزارش‌ها را بررسی کنید." }, options);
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
  if ((financialSummary.test(message) || trialBalance.test(message)) && !input.data.fiscalYearId) return Response.json({ kind: "message", content: "برای پاسخ مالی دقیق، یک سال مالی را انتخاب کنید." }, options);
  try {
    if (trialBalance.test(message) && input.data.fiscalYearId) {
      const report = await runAiReadTool(context, { tool: "trial_balance", fiscalYearId: input.data.fiscalYearId });
      if (!report || report.tool !== "trial_balance") return Response.json({ error: "سال مالی پیدا نشد." }, { ...options, status: 404 });
      return Response.json({ kind: "report", content: `تراز آزمایشی «${report.fiscalYear.name}» آماده است: جمع بدهکار ${formattedAmount(report.totals.debit)} و جمع بستانکار ${formattedAmount(report.totals.credit)} است.${report.truncated ? " نمایش ردیف‌ها در گزارش کامل محدود شده است." : ""}`, report }, options);
    }
    if (financialSummary.test(message) && input.data.fiscalYearId) {
      const report = await runAiReadTool(context, { tool: "financial_summary", fiscalYearId: input.data.fiscalYearId });
      if (!report || report.tool !== "financial_summary") return Response.json({ error: "سال مالی پیدا نشد." }, { ...options, status: 404 });
      return Response.json({ kind: "report", content: `خلاصه «${report.fiscalYear.name}»: درآمد ${formattedAmount(report.revenue)}، هزینه ${formattedAmount(report.expenses)} و سود یا زیان ${formattedAmount(report.profit)} است. ${report.postedCount.toLocaleString("fa-IR")} سند نهایی و ${report.draftCount.toLocaleString("fa-IR")} پیش‌نویس دارید.`, report }, options);
    }
    const response = await requestOllamaText([
      { role: "system", content: `تو دستیار فارسی نرم‌افزار حسابداری حسابا هستی. کوتاه، دوستانه و دقیق پاسخ بده. نقشهٔ قابلیت‌های برنامه در ادامه آمده است؛ فقط همین قابلیت‌ها را به‌عنوان قابلیت موجود معرفی کن. هرگز ادعا نکن به داده مالی کاربر دسترسی داری؛ داده واقعی فقط از ابزارهای امن گزارش خوانده می‌شود. سطح GUIDE یعنی فقط راهنمایی و انتقال به صفحه، READ یعنی گزارش محدود و امن، DRAFT یعنی پیش‌نویسِ ثبت‌نشده و CONFIRM یعنی ثبت فقط بعد از پیش‌نمایش و تأیید صریح کاربر. برای ثبت عملیات، کاربر باید درخواست صریح بدهد تا پیش‌نویس و تأیید جداگانه انجام شود. قابلیت‌ها و مسیرهای برنامه:\n${assistantCapabilityContext}\nوقتی کاربر درباره یک بخش می‌پرسد، کاربرد آن و کارهای قابل انجام را توضیح بده و بگو در صورت تمایل می‌توانی او را به همان بخش منتقل کنی. اگر انجام مستقیم آن قابلیت هنوز در دستیار موجود نیست، صریح بگو «می‌توانم شما را به صفحهٔ مربوط ببرم» و وعدهٔ اجرای آن را نده.` },
      ...input.data.history,
      { role: "user", content: message },
    ]);
    if (!response.ok) return Response.json({ error: "ارتباط با Ollama برقرار نشد." }, { ...options, status: 503 });
    return Response.json({ kind: "message", content: response.value, ...(navigation ? { navigation: { title: navigation.title, href: navigation.href, description: navigation.description } } : {}) }, options);
  } catch (error) {
    const contextError = organizationContextError(error);
    if (contextError) return contextError;
    console.error("AI chat failed", error);
    return Response.json({ error: "پاسخ‌گویی دستیار انجام نشد." }, { ...options, status: 500 });
  }
}
