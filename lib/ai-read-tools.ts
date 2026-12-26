import "server-only";

import { z } from "zod";
import type { OrganizationContext } from "@/lib/organization-context";
import { guardOrganizationRead, OrganizationContextError } from "@/lib/organization-context";
import { prisma } from "@/lib/prisma";

const fiscalYearId = z.string().cuid();
const period = z.enum(["today","month","previous_month"]).optional();

function periodDates(key:z.infer<typeof period>, year:{startDate:Date;endDate:Date}) {
  if (!key) return {gte:year.startDate,lte:year.endDate};
  const today = new Date(new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(new Date())+"T00:00:00Z");
  const monthStart=(date:Date)=>{
    const day=Number(new Intl.DateTimeFormat("en-US-u-ca-persian",{day:"numeric",timeZone:"UTC"}).format(date));
    return new Date(date.getTime()-(day-1)*86400000);
  };
  const lastDay = key==="previous_month" ? new Date(monthStart(today).getTime()-86400000) : today;
  const firstDay=key==="today"?today:monthStart(lastDay);
  const gte=firstDay<year.startDate?year.startDate:firstDay;
  const lte=lastDay>year.endDate?year.endDate:lastDay;
  if(gte>lte) throw new OrganizationContextError(400,"بازهٔ موردنظر خارج از سال مالی انتخاب‌شده است.");
  return {gte,lte};
}

export const aiReadToolInputSchema = z.discriminatedUnion("tool", [
  z.strictObject({tool:z.literal("party_ranking"), fiscalYearId, purpose:z.enum(["RECEIVABLE","PAYABLE"])}),
  z.strictObject({ tool: z.literal("list_fiscal_years") }),
  z.strictObject({ tool: z.literal("financial_summary"), fiscalYearId, period }),
  z.strictObject({ tool: z.literal("trial_balance"), fiscalYearId, period }),
  z.strictObject({ tool: z.literal("profit_loss"), fiscalYearId, period }),
]);

export type AiReadToolInput = z.infer<typeof aiReadToolInputSchema>;

export const aiReadToolDefinitions = [
  {name:"party_ranking",description:"بزرگ‌ترین مانده‌های دریافتنی یا پرداختنی در سال مالی را برمی‌گرداند."},
  { name: "list_fiscal_years", description: "فهرست سال‌های مالی مجاز سازمان فعال را برمی‌گرداند." },
  { name: "financial_summary", description: "خلاصه درآمد، هزینه، سود و تعداد اسناد سال مالی را برمی‌گرداند." },
  { name: "trial_balance", description: "تراز آزمایشی سال مالی را با سقف ۲۰۰ سطر برمی‌گرداند." },
  { name: "profit_loss", description: "گزارش سود و زیان سال مالی را با سقف ۱۰۰ سطر برمی‌گرداند." },
] as const;

const amount = (value: { toFixed(dp: number): string } | null | undefined) => BigInt(value?.toFixed(0) ?? "0");
const yearSelect = { id: true, name: true, startDate: true, endDate: true, status: true } as const;

export async function runAiReadTool(context: OrganizationContext, input: AiReadToolInput) {
  return prisma.$transaction(async (tx) => {
    await guardOrganizationRead(tx, context);
    if (input.tool === "list_fiscal_years") {
      const years = await tx.fiscalYear.findMany({ where: { organizationId: context.organizationId }, orderBy: { startDate: "desc" }, select: yearSelect });
      return { tool: input.tool, years };
    }

    const year = await tx.fiscalYear.findFirst({ where: { id: input.fiscalYearId, organizationId: context.organizationId }, select: yearSelect });
    if (!year) return null;

    if (input.tool === "party_ranking") {
      const links=await tx.partyAccount.findMany({where:{organizationId:context.organizationId,purpose:input.purpose},
        select:{accountId:true,party:{select:{name:true}},account:{select:{code:true}}}});
      const movements=await tx.journalLine.groupBy({
        by:["accountId"],where:{organizationId:context.organizationId,accountId:{in:links.map(link=>link.accountId)},
          entry:{organizationId:context.organizationId,fiscalYearId:year.id,status:"POSTED"}},
        _sum:{debit:true,credit:true},
      });
      const balances=new Map(movements.map(m=>[m.accountId,amount(m._sum.debit)-amount(m._sum.credit)]));
      const rows=links.map(link=>({name:link.party.name,code:link.account.code,
        balance:(balances.get(link.accountId)??0n)*(input.purpose==="RECEIVABLE"?1n:-1n)}))
        .filter(row=>row.balance>0n).sort((a,b)=>a.balance===b.balance?a.code.localeCompare(b.code):a.balance>b.balance?-1:1);
      return {tool:input.tool,fiscalYear:year,count:rows.length,total:rows.reduce((sum,r)=>sum+r.balance,0n).toString(),
        rows:rows.slice(0,10).map(r=>({...r,balance:r.balance.toString()}))};
    }
    const date=periodDates(input.period,year);
    const range={from:date.gte.toISOString().slice(0,10),to:date.lte.toISOString().slice(0,10)};
    if (input.tool === "financial_summary") {
      const [revenue, expenses, counts] = await Promise.all([
        tx.journalLine.aggregate({ where: { organizationId: context.organizationId, entry: { organizationId: context.organizationId, fiscalYearId: year.id, date, status: "POSTED", kind: { not: "CLOSING_TEMPORARY" } }, account: { organizationId: context.organizationId, type: "REVENUE" } }, _sum: { debit: true, credit: true } }),
        tx.journalLine.aggregate({ where: { organizationId: context.organizationId, entry: { organizationId: context.organizationId, fiscalYearId: year.id, date, status: "POSTED", kind: { not: "CLOSING_TEMPORARY" } }, account: { organizationId: context.organizationId, type: "EXPENSE" } }, _sum: { debit: true, credit: true } }),
        tx.journalEntry.groupBy({ by: ["status"], where: { organizationId: context.organizationId, fiscalYearId: year.id, date }, _count: { _all: true } }),
      ]);
      const revenueTotal = amount(revenue._sum.credit) - amount(revenue._sum.debit);
      const expenseTotal = amount(expenses._sum.debit) - amount(expenses._sum.credit);
      return { tool: input.tool, fiscalYear: year, range, revenue: revenueTotal.toString(), expenses: expenseTotal.toString(), profit: (revenueTotal - expenseTotal).toString(), postedCount: counts.find((row) => row.status === "POSTED")?._count._all ?? 0, draftCount: counts.find((row) => row.status === "DRAFT")?._count._all ?? 0 };
    }

    const totals = await tx.journalLine.groupBy({
      by: ["accountId"],
      where: {
        organizationId: context.organizationId,
        entry: { organizationId: context.organizationId, fiscalYearId: year.id, date, status: "POSTED", ...(input.tool === "profit_loss" ? { kind: { not: "CLOSING_TEMPORARY" } } : {}) },
        ...(input.tool === "profit_loss" ? { account: { organizationId: context.organizationId, type: { in: ["REVENUE", "EXPENSE"] } } } : {}),
      },
      _sum: { debit: true, credit: true },
    });
    const accounts = await tx.ledgerAccount.findMany({ where: { organizationId: context.organizationId, id: { in: totals.map((row) => row.accountId) } }, select: { id: true, code: true, name: true, type: true } });
    const accountsById = new Map(accounts.map((account) => [account.id, account]));

    if (input.tool === "profit_loss") {
      let revenue = 0n, expenses = 0n;
      const rows = totals.map((total) => {
        const account = accountsById.get(total.accountId);
        if (!account || (account.type !== "REVENUE" && account.type !== "EXPENSE")) throw new Error("AI read tool account mismatch");
        const net = account.type === "REVENUE" ? amount(total._sum.credit) - amount(total._sum.debit) : amount(total._sum.debit) - amount(total._sum.credit);
        if (account.type === "REVENUE") revenue += net; else expenses += net;
        return { code: account.code, name: account.name, type: account.type, net: net.toString() };
      }).sort((a, b) => a.code.localeCompare(b.code, "en"));
      return { tool: input.tool, fiscalYear: year, range, rows: rows.slice(0, 100), truncated: rows.length > 100, totals: { revenue: revenue.toString(), expenses: expenses.toString(), profit: (revenue - expenses).toString() } };
    }

    let debit = 0n, credit = 0n, debitBalance = 0n, creditBalance = 0n;
    const rows = totals.map((total) => {
      const account = accountsById.get(total.accountId);
      if (!account) throw new Error("AI read tool account missing");
      const accountDebit = amount(total._sum.debit), accountCredit = amount(total._sum.credit), balance = accountDebit - accountCredit;
      const accountDebitBalance = balance > 0n ? balance : 0n, accountCreditBalance = balance < 0n ? -balance : 0n;
      debit += accountDebit; credit += accountCredit; debitBalance += accountDebitBalance; creditBalance += accountCreditBalance;
      return { code: account.code, name: account.name, type: account.type, debit: accountDebit.toString(), credit: accountCredit.toString(), debitBalance: accountDebitBalance.toString(), creditBalance: accountCreditBalance.toString() };
    }).sort((a, b) => a.code.localeCompare(b.code, "en"));
    return { tool: input.tool, fiscalYear: year, range, rows: rows.slice(0, 200), truncated: rows.length > 200, totals: { debit: debit.toString(), credit: credit.toString(), debitBalance: debitBalance.toString(), creditBalance: creditBalance.toString() } };
  }, { isolationLevel: "RepeatableRead" });
}
