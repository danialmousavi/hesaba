import { z } from "zod";
import { calculateInvoice, InvoiceCalculationError } from "@/lib/invoice-calculation";

const amount = z.string().regex(/^(0|[1-9]\d{0,19})$/);
const purchaseLine = z.strictObject({
  productId: z.string().cuid(),
  debitAccountId: z.string().cuid(),
  quantity: z.string().max(19),
  unitPrice: amount,
  discountAmount: amount,
  taxAmount: amount,
});

export const purchaseInvoiceInput = z.strictObject({
  fiscalYearId: z.string().cuid(),
  supplierId: z.string().cuid(),
  date: z.iso.date(),
  supplierReference: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).nullable().optional(),
  taxAccountId: z.string().cuid().nullable(),
  lines: z.array(purchaseLine).min(1).max(100),
}).superRefine((input, ctx) => {
  const date = new Date(`${input.date}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== input.date) {
    ctx.addIssue({ code: "custom", path: ["date"], message: "تاریخ معتبر نیست." });
  }
  try {
    const calculation = calculateInvoice(input.lines);
    if (calculation.totals.taxAmount !== "0" && !input.taxAccountId) {
      ctx.addIssue({ code: "custom", path: ["taxAccountId"], message: "برای مالیات حساب انتخاب کنید." });
    }
  } catch (error) {
    if (!(error instanceof InvoiceCalculationError)) throw error;
    ctx.addIssue({ code: "custom", path: ["lines"], message: "تعداد یا مبالغ اقلام معتبر نیست." });
  }
});

export type PurchaseInvoiceInput = z.infer<typeof purchaseInvoiceInput>;
