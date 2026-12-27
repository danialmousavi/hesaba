import { z } from "zod";
import { runAiReadTool } from "@/lib/ai-read-tools";
import type { OrganizationContext } from "@/lib/organization-context";

const topic = z.enum(["financial_summary", "profit_loss", "trial_balance", "receivables", "payables"]);
type Topic = z.infer<typeof topic>;
export const reportContextSchema = z.strictObject({
  fiscalYearId: z.string().cuid(),
  topics: z.array(topic).min(1).max(4),
  period: z.enum(["today", "month", "previous_month", "year"]),
});
type ReportContext = z.infer<typeof reportContextSchema>;
const ranking = (t: Topic) => t === "receivables" || t === "payables";
const money = (value: string | bigint) => BigInt(value).toLocaleString("fa-IR") + " ریال";
const date = (iso: string) => new Intl.DateTimeFormat("fa-IR", { timeZone: "UTC" }).format(new Date(iso));

export function planReports(message: string, previous?: ReportContext) {
  const text = message.replace(/[‌\s]+/g, " ").replace(/[؟?!.،]/g, "").trim();
  const last = /ماه (?:قبل|پیش|گذشته)/.test(text);
  const current = /این ماه|ماه جاری/.test(text);
  const compare = (last && current) || (/مقایسه|نسبت به ماه|فرق.*ماه|تفاوت.*ماه/.test(text) && (last || current || !!previous));
  if (!compare && !/ماه (?:قبل|پیش|گذشته) چطور$/.test(text) && /چیست|چیه|تعریف|توضیح|چطور|چگونه|کجاست|راهنمای|فرق|تفاوت|یعنی چه/.test(text)) return null;
  const follow = /^(?:و |پس |برای |حالا )?(?:ماه قبل|ماه پیش|ماه گذشته|این ماه|ماه جاری|امروز|کل سال(?: مالی)?|همین بازه|همون بازه)(?: چی| چطور| چقدر بود| رو هم بگو| هم بگو)?$/.test(text);
  const insights = /تحلیل مالی|تحلیل عملکرد|پیشنهاد مالی|چه پیشنهادی داری|تحلیلش کن/.test(text);
  const topics: Topic[] = [];
  if (/سود\s*(?:و|یا)\s*زیان|صورت سود/.test(text)) topics.push("profit_loss");
  else if (/خلاصه|عملکرد|سود|زیان|درآمد|هزینه/.test(text)) topics.push("financial_summary");
  const trial = /تراز/.test(text);
  if (trial) topics.push("trial_balance");
  if (/بدهکاران|بدهکارها|بیشترین طلب/.test(text) || (!trial && /بدهکار/.test(text))) topics.push("receivables");
  if (/طلبکار|بستانکاران|بیشترین بدهی(?: به)?/.test(text) || (!trial && /بستانکار/.test(text))) topics.push("payables");
  if (!topics.length && (follow || compare || insights)) topics.push(...(previous?.topics ?? []));
  if (!topics.length && (insights || compare)) topics.push("financial_summary");
  if (!topics.length) return follow ? { clarification: "کدام گزارش را می‌خواهید؟ مثلاً «سود ماه قبل» یا «تراز امروز»." } : null;
  const continuing = /همین بازه|همون بازه|تحلیلش کن|چه پیشنهادی داری|همون دوره| چی$|هم بگو$/.test(text);
  const period: ReportContext["period"] = compare ? "month" : last ? "previous_month" : current ? "month" :
    text.includes("امروز") ? "today" : continuing && !/سال/.test(text) && !topics.every(ranking) ? previous?.period ?? "year" : "year";
  if ((period !== "year" || compare) && topics.every(ranking)) {
    return { clarification: "ماندهٔ اشخاص فقط برای کل سال مالی در دسترس است. برای مقایسهٔ ماهانه، سود یا تراز را انتخاب کنید." };
  }
  return { topics: [...new Set(topics)], period, compare };
}

type Plan = Extract<NonNullable<ReturnType<typeof planReports>>, { topics: Topic[] }>;
export async function answerReports(context: OrganizationContext, fiscalYearId: string, plan: Plan) {
  const sections = [];
  const tips: string[] = [];
  for (const key of plan.topics) {
    const periods = plan.compare && !ranking(key) ? ["month", "previous_month"] as const : [plan.period];
    let currentProfit: bigint | undefined;
    for (const period of periods) {
      const report = await runAiReadTool(context, key === "receivables" || key === "payables"
        ? { tool: "party_ranking", fiscalYearId, purpose: key === "payables" ? "PAYABLE" : "RECEIVABLE" }
        : { tool: key, fiscalYearId, period: period === "year" ? undefined : period });
      if (!report || report.tool === "list_fiscal_years") return null;
      const year = "«" + report.fiscalYear.name + "»";
      if (report.tool === "party_ranking") {
        const title = key === "payables" ? "طلبکاران" : "بدهکاران";
        const rows = report.rows.map(r => r.name + " (" + r.code + ") · " + money(r.balance));
        const first = report.rows[0];
        if (first) tips.push((key === "payables" ? "برای برنامه‌ریزی پرداخت، سررسیدهای " : "برای پیگیری وصول، فاکتورهای ") +
          first.name + " را بررسی کنید. سهم این شخص از ماندهٔ " + title + " " +
          (BigInt(first.balance) * 100n / BigInt(report.total)).toLocaleString("fa-IR") + "٪ است.");
        const content = [title + " · کل سال مالی " + year, report.count
          ? "جمع " + report.count.toLocaleString("fa-IR") + " نفر · " + money(report.total)
          : "ماندهٔ مثبتی وجود ندارد.", ...rows];
        if (report.count > 10) content.push("۱۰ ماندهٔ بزرگ‌تر نمایش داده شده‌اند.");
        sections.push({ content: content.join("\n"), report });
        continue;
      }
      const range = year + " · " + date(report.range.from) + " تا " + date(report.range.to);
      if (report.tool === "trial_balance") {
        sections.push({ content: "تراز آزمایشی " + range + (report.truncated ? " · نمایش ردیف‌ها محدود است." : ""), report });
        continue;
      }
      const totals = report.tool === "financial_summary"
        ? { revenue: report.revenue, expenses: report.expenses, profit: report.profit } : report.totals;
      const profit = BigInt(totals.profit);
      const title = report.tool === "financial_summary" ? "خلاصهٔ عملکرد " : "سود و زیان ";
      const counts = report.tool === "financial_summary" ? "\n" + report.postedCount.toLocaleString("fa-IR") +
        " سند نهایی و " + report.draftCount.toLocaleString("fa-IR") + " پیش‌نویس" : "";
      sections.push({ content: title + range + counts, report: { ...report, totals } });
      if (currentProfit !== undefined) {
        const delta = currentProfit - profit;
        tips.push("تغییر سود این ماه تا امروز نسبت به ماه قبل در محدودهٔ سال مالی " +
          (delta === 0n ? "صفر است." : money(delta < 0n ? -delta : delta) + (delta > 0n ? " افزایش" : " کاهش")) +
          " · ماه جاری هنوز ممکن است کامل نشده باشد.");
      } else {
        currentProfit = profit;
        if (profit < 0n) tips.push("هزینه‌ها " + money(-profit) + " بیشتر از درآمدند. سرفصل‌های هزینه را در گزارش سود و زیان بررسی کنید.");
        else if (BigInt(totals.revenue) > 0n) tips.push("به ازای هر ۱۰۰ ریال درآمد، حدود " +
          ((profit * 100n + BigInt(totals.revenue) / 2n) / BigInt(totals.revenue)).toLocaleString("fa-IR") + " ریال سود ثبت شده است.");
        else if (report.tool === "financial_summary" && !report.postedCount) tips.push("سند نهایی در این بازه ثبت نشده است. تاریخ‌ها و پیش‌نویس‌ها را بررسی کنید.");
      }
    }
  }
  // Dashboard shortcuts consume plain text; the chat renders structured sections.
  const content = sections.map(({content, report}) => {
    if (report.tool === "party_ranking") return content;
    if (report.tool === "trial_balance") {
      return content + "\nجمع بدهکار " + money(report.totals.debit) + " و جمع بستانکار " + money(report.totals.credit);
    }
    const { revenue, expenses, profit } = report.totals;
    return content + "\nدرآمد " + money(revenue) + "، هزینه " + money(expenses) + "، سود یا زیان " + money(profit);
  }).join("\n\n");
  const hasRanking = plan.topics.some(ranking);
  return {
    kind: "report", report: sections[0].report, content,
    sections: sections.map(({ content, report }) => ({ content, report: { totals: "totals" in report ? report.totals : undefined } })),
    tips,
    reportContext: { fiscalYearId, topics: plan.topics, period: plan.period },
    suggestions: plan.topics.every(ranking) ? ["بدهکاران و طلبکاران", "تحلیل مالی این ماه"] :
      ["ماه قبل چی؟", "با ماه قبل مقایسه کن", "بدهکاران و طلبکاران"],
    navigation: hasRanking ? { title: "مانده اشخاص", href: "/dashboard/reports/party-balances", description: "جزئیات حساب‌های دریافتنی و پرداختنی" } : undefined,
  };
}
