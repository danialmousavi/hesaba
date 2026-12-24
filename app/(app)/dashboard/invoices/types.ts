export type Year = { id: string; name: string; status: "OPEN" | "CLOSED"; startDate: string; endDate: string };
export type Customer = { id: string; name: string; receivable: { id: string; code: string; name: string; isActive: boolean; hasChildren: boolean } | null };
export type Product = { id: string; name: string; code: string; unit: string; price: string };
export type IssueAccount = { id: string; name: string; code: string; type: "REVENUE" | "LIABILITY" };
export type Invoice = { id: string; revision: number; status: "DRAFT" | "ISSUED" | "CANCELLED"; number: number | null; journalEntryId: string | null; fiscalYearId: string; customerId: string; customerName: string; date: string; description: string | null; allocationCount: number; cancellation: { reversalEntryId: string; reason: string; actorName: string; createdAt: string; reversalEntry: { number: number; date: string } } | null; totals: { subtotal: string; discountAmount: string; taxableAmount: string; taxAmount: string; total: string }; lines: { id: string; productId: string; productCode: string; productName: string; unit: string; quantity: string; unitPrice: string; discountAmount: string; taxAmount: string; amounts: { total: string } }[] };

export type DebitAccount = { id: string; code: string; name: string };
