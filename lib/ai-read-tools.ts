import "server-only";

import { z } from "zod";
import type { OrganizationContext } from "@/lib/organization-context";
import { guardOrganizationRead } from "@/lib/organization-context";
import { prisma } from "@/lib/prisma";

const fiscalYearId = z.string().cuid();

export const aiReadToolInputSchema = z.discriminatedUnion("tool", [
  z.strictObject({ tool: z.literal("list_fiscal_years") }),
  z.strictObject({ tool: z.literal("financial_summary"), fiscalYearId }),
  z.strictObject({ tool: z.literal("trial_balance"), fiscalYearId }),
  z.strictObject({ tool: z.literal("profit_loss"), fiscalYearId }),
]);

export type AiReadToolInput = z.infer<typeof aiReadToolInputSchema>;

export const aiReadToolDefinitions = [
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

    if (input.tool === "financial_summary") {
      const [revenue, expenses, counts] = await Promise.all([
        tx.journalLine.aggregate({ where: { organizationId: context.organizationId, entry: { organizationId: context.organizationId, fiscalYearId: year.id, status: "POSTED", kind: { not: "CLOSING_TEMPORARY" } }, account: { organizationId: context.organizationId, type: "REVENUE" } }, _sum: { debit: true, credit: true } }),
        tx.journalLine.aggregate({ where: { organizationId: context.organizationId, entry: { organizationId: context.organizationId, fiscalYearId: year.id, status: "POSTED", kind: { not: "CLOSING_TEMPORARY" } }, account: { organizationId: context.organizationId, type: "EXPENSE" } }, _sum: { debit: true, credit: true } }),
        tx.journalEntry.groupBy({ by: ["status"], where: { organizationId: context.organizationId, fiscalYearId: year.id }, _count: { _all: true } }),
      ]);
      const revenueTotal = amount(revenue._sum.credit) - amount(revenue._sum.debit);
      const expenseTotal = amount(expenses._sum.debit) - amount(expenses._sum.credit);
      return { tool: input.tool, fiscalYear: year, revenue: revenueTotal.toString(), expenses: expenseTotal.toString(), profit: (revenueTotal - expenseTotal).toString(), postedCount: counts.find((row) => row.status === "POSTED")?._count._all ?? 0, draftCount: counts.find((row) => row.status === "DRAFT")?._count._all ?? 0 };
    }

    const totals = await tx.journalLine.groupBy({
      by: ["accountId"],
      where: {
        organizationId: context.organizationId,
        entry: { organizationId: context.organizationId, fiscalYearId: year.id, status: "POSTED", ...(input.tool === "profit_loss" ? { kind: { not: "CLOSING_TEMPORARY" } } : {}) },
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
      return { tool: input.tool, fiscalYear: year, rows: rows.slice(0, 100), truncated: rows.length > 100, totals: { revenue: revenue.toString(), expenses: expenses.toString(), profit: (revenue - expenses).toString() } };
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
    return { tool: input.tool, fiscalYear: year, rows: rows.slice(0, 200), truncated: rows.length > 200, totals: { debit: debit.toString(), credit: credit.toString(), debitBalance: debitBalance.toString(), creditBalance: creditBalance.toString() } };
  }, { isolationLevel: "RepeatableRead" });
}
