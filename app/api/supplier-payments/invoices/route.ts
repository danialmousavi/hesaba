import { z } from "zod";
import { calculateInvoice } from "@/lib/invoice-calculation";
import { guardOrganizationRead, organizationContext, organizationContextError } from "@/lib/organization-context";
import { prisma } from "@/lib/prisma";

const headers = { "Cache-Control": "private, no-store" };
const querySchema = z.strictObject({
  partyId: z.string().cuid(),
  fiscalYearId: z.string().cuid().optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export async function GET(request: Request) {
  try {
    const member = await organizationContext(request, 403);
    const search = new URL(request.url).searchParams;
    if (new Set(search.keys()).size !== [...search.keys()].length) return Response.json({ error: "پارامتر تکراری معتبر نیست." }, { status: 400, headers });
    const parsed = querySchema.safeParse(Object.fromEntries(search));
    if (!parsed.success) return Response.json({ error: "پارامترهای جست‌وجو معتبر نیستند." }, { status: 400, headers });
    const { partyId, fiscalYearId, page, pageSize } = parsed.data;
    const result = await prisma.$transaction(async (tx) => {
      await guardOrganizationRead(tx, member);
      const supplier = await tx.party.findFirst({ where: { id: partyId, organizationId: member.organizationId, isSupplier: true }, select: { id: true } });
      if (!supplier) return null;
      if (fiscalYearId && !await tx.fiscalYear.findFirst({ where: { id: fiscalYearId, organizationId: member.organizationId }, select: { id: true } })) return null;
      const where = { organizationId: member.organizationId, supplierId: partyId, status: "ISSUED" as const, ...(fiscalYearId ? { fiscalYearId } : {}) };
      const [invoices, total] = await Promise.all([
        tx.purchaseInvoice.findMany({ where, orderBy: [{ date: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, supplierReference: true, date: true, fiscalYearId: true, lines: { select: { quantity: true, unitPrice: true, discountAmount: true, taxAmount: true } }, allocations: { where: { payment: { status: "POSTED", type: "PAYMENT" } }, select: { amount: true } } } }),
        tx.purchaseInvoice.count({ where }),
      ]);
      return { invoices: invoices.map((invoice) => {
        const totalAmount = BigInt(calculateInvoice(invoice.lines.map((line) => ({ quantity: line.quantity.toFixed(3), unitPrice: line.unitPrice.toFixed(0), discountAmount: line.discountAmount.toFixed(0), taxAmount: line.taxAmount.toFixed(0) }))).totals.total);
        const allocated = invoice.allocations.reduce((sum, item) => sum + BigInt(item.amount.toFixed(0)), 0n);
        if (allocated > totalAmount) throw new Error("Purchase invoice overallocated");
        return { id: invoice.id, supplierReference: invoice.supplierReference, date: invoice.date.toISOString().slice(0, 10), fiscalYearId: invoice.fiscalYearId, total: totalAmount.toString(), allocated: allocated.toString(), remaining: (totalAmount - allocated).toString() };
      }), total, page, pageSize };
    }, { isolationLevel: "RepeatableRead" });
    return result ? Response.json(result, { headers }) : Response.json({ error: "تأمین‌کننده یا سال مالی پیدا نشد." }, { status: 404, headers });
  } catch (error) {
    const contextError = organizationContextError(error);
    if (contextError) return contextError;
    console.error("Purchase invoice balances failed", error);
    return Response.json({ error: "دریافت مانده فاکتورهای خرید انجام نشد." }, { status: 500, headers });
  }
}
