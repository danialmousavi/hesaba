import type { Prisma } from "@/generated/prisma/client";

export async function transactionTotals(tx: Prisma.TransactionClient, where: Prisma.FinancialTransactionWhereInput) {
  const groups = await tx.financialTransaction.groupBy({
    by: ["type"], where, _sum: { amount: true }, _count: { _all: true },
  });
  const totals = { INCOME: "0", EXPENSE: "0" };
  for (const row of groups) totals[row.type] = row._sum.amount?.toFixed(0) ?? "0";
  return { total: groups.reduce((count, row) => count + row._count._all, 0), totals };
}
