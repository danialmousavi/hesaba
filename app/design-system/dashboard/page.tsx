import { notFound } from "next/navigation";
import { DashboardSummary } from "@/app/(app)/dashboard/dashboard-summary";
import { Workspace } from "@/app/(app)/dashboard/workspace";

export default function DashboardPreview() {
  if (process.env.NODE_ENV !== "development") notFound();
  const year = { id: "sample", name: "۱۴۰۵", status: "OPEN" as const, startDate: "2026-03-21", endDate: "2027-03-20" };
  const months = [[32, 19], [49, 28], [41, 22], [56, 31], [63, 26], [72, 39], [59, 34], [86, 45]]
    .map(([income, expense], index) => ({
      year: 1405, month: index + 1, revenue: String(income * 1000000), expenses: String(expense * 1000000),
    }));
  const revenue = months.reduce((total, item) => total + BigInt(item.revenue), 0n);
  const expenses = months.reduce((total, item) => total + BigInt(item.expenses), 0n);
  const transactions = [
    { id: "1", date: "2026-11-18", description: "طراحی هویت بصری", amount: "28000000", type: "INCOME" as const },
    { id: "2", date: "2026-11-17", description: "خرید لوازم دفتر", amount: "4500000", type: "EXPENSE" as const },
    { id: "3", date: "2026-11-15", description: "پشتیبانی ماهانه", amount: "17000000", type: "INCOME" as const },
  ];
  const sales = months.map(({ year, month, revenue }) => ({ year, month, amount: String(BigInt(revenue) / 2n), count: "3" }));
  return <Workspace date="چهارشنبه ۲۷ آبان ۱۴۰۵" signOut={null}>
    <DashboardSummary organization="استودیو نمونه" user="سارا" years={[year]} cashAccounts={[]} preview={{
      months,
      sales: { fiscalYear: year, months: sales, totals: { count: "24", amount: String(revenue / 2n) } },
      summary: {
        fiscalYear: year, revenue: String(revenue), expenses: String(expenses), profit: String(revenue - expenses),
        postedCount: 85, draftCount: 3, recentTransactions: transactions,
        recentPosted: transactions.map((item, index) => ({ ...item, number: 85 - index })),
      },
      balances: {
        asOf: year.endDate, systemOpeningRecorded: true,
        receivables: { debitBalance: "81000000", creditBalance: "0", linkedAccounts: 8, partiesWithoutAccount: 0 },
        payables: { debitBalance: "0", creditBalance: "24000000", linkedAccounts: 4, partiesWithoutAccount: 0 },
        cash: { selected: true, net: "95000000", accounts: [{ id: "1", code: "101", name: "صندوق", isActive: true, net: "95000000" }] },
      },
    }} />
  </Workspace>;
}
