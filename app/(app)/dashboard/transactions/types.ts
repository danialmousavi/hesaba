export type Year = { id: string; name: string; status: "OPEN" | "CLOSED"; startDate: string; endDate: string };
export type Account = { id: string; name: string; code: string; type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE"; assignedToParty: boolean };
type Transaction = { id: string; fiscalYearId: string; type: "INCOME" | "EXPENSE"; date: string; amount: string; description: string; paymentMethod: "CASH" | "BANK_TRANSFER" | "OTHER"; fiscalYear: { name: string; status: "OPEN" | "CLOSED" }; categoryAccount: { code: string; name: string }; settlementAccount: { code: string; name: string } };

export type Draft = Transaction & {
  status: "DRAFT"; updatedAt: string; categoryAccountId: string; settlementAccountId: string;
};
export type Posted = Transaction & {
  status: "POSTED"; journalEntry: { id: string; number: number } | null;
};
export type Operation = Draft["type"];
export const methods = { CASH: "نقدی", BANK_TRANSFER: "انتقال بانکی", OTHER: "سایر" };
export const labels = { INCOME: "درآمد", EXPENSE: "هزینه" };
