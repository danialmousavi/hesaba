import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { calculateInvoice, InvoiceCalculationError } from "@/lib/invoice-calculation";
import { guardOrganizationRead, guardOrganizationWrite, organizationContext, organizationContextError } from "@/lib/organization-context";
import { isTransactionConflict } from "@/lib/prisma-errors";
import { prisma } from "@/lib/prisma";

const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
const inputSchema = z.strictObject({ requestKey: z.uuid().transform((value) => value.toLowerCase()), invoiceId: z.string().cuid(), amount: z.string().regex(/^[1-9]\d{0,19}$/) });
type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const member = await organizationContext(request, 403);
    const id = z.string().cuid().safeParse((await params).id);
    if (!id.success) return fail("شناسه پرداخت معتبر نیست.", 400);
    const result = await prisma.$transaction(async (tx) => {
      await guardOrganizationRead(tx, member);
      const payment = await tx.payment.findFirst({ where: { id: id.data, organizationId: member.organizationId, type: "PAYMENT", status: "POSTED" }, select: { amount: true, purchaseAllocations: { select: { id: true, invoiceId: true, amount: true, createdAt: true } } } });
      if (!payment) return null;
      const allocated = payment.purchaseAllocations.reduce((sum, item) => sum + BigInt(item.amount.toFixed(0)), 0n);
      const total = BigInt(payment.amount.toFixed(0));
      if (allocated > total) throw new Error("Purchase payment overallocated");
      return { amount: total.toString(), allocated: allocated.toString(), remaining: (total - allocated).toString(), allocations: payment.purchaseAllocations.map((item) => ({ ...item, amount: item.amount.toFixed(0) })) };
    }, { isolationLevel: "RepeatableRead" });
    return result ? Response.json(result, { headers }) : fail("پرداخت پیدا نشد.", 404);
  } catch (error) {
    return organizationContextError(error) ?? fail("دریافت تخصیص‌ها انجام نشد.", 500);
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return fail("مبدأ درخواست معتبر نیست.", 403);
  try {
    const member = await organizationContext(request, 403);
    if (member.role === "VIEWER") return fail("اجازه تخصیص پرداخت ندارید.", 403);
    const id = z.string().cuid().safeParse((await params).id);
    const input = inputSchema.safeParse(await request.json().catch(() => null));
    if (!id.success || !input.success) return fail("اطلاعات تخصیص معتبر نیست.", 400);
    const result = await prisma.$transaction(async (tx) => {
      await guardOrganizationWrite(tx, member, request, ["ADMIN", "ACCOUNTANT"]);
      const initial = await tx.payment.findFirst({ where: { id: id.data, organizationId: member.organizationId, type: "PAYMENT", status: "POSTED" }, select: { fiscalYearId: true } });
      if (!initial) return { status: 404, error: "پرداخت پیدا نشد." } as const;
      await tx.$queryRaw`SELECT id FROM "FiscalYear" WHERE id = ${initial.fiscalYearId} AND "organizationId" = ${member.organizationId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${id.data} AND "organizationId" = ${member.organizationId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "PurchaseInvoice" WHERE id = ${input.data.invoiceId} AND "organizationId" = ${member.organizationId} FOR UPDATE`;
      const payment = await tx.payment.findFirst({ where: { id: id.data, organizationId: member.organizationId, type: "PAYMENT", status: "POSTED" }, select: { id: true, partyId: true, fiscalYearId: true, date: true, amount: true, fiscalYear: { select: { status: true } } } });
      if (!payment) return { status: 404, error: "پرداخت پیدا نشد." } as const;
      const prior = await tx.purchaseAllocationRequest.findUnique({ where: { organizationId_requestKey: { organizationId: member.organizationId, requestKey: input.data.requestKey } } });
      if (prior) {
        if (prior.paymentId !== payment.id || prior.invoiceId !== input.data.invoiceId || prior.amount.toFixed(0) !== input.data.amount) return { status: 409, error: "شناسه درخواست قبلاً برای اطلاعات دیگری استفاده شده است." } as const;
        const active = await tx.purchasePaymentAllocation.findFirst({ where: { id: prior.allocationId, organizationId: member.organizationId, paymentId: payment.id } });
        return active ? { status: 200, allocation: { id: active.id, amount: active.amount.toFixed(0) }, replay: true } as const : { status: 409, error: "تخصیص این درخواست قبلاً رفع شده است؛ برای تخصیص مجدد درخواست جدید ارسال کنید." } as const;
      }
      if (payment.fiscalYear.status !== "OPEN") return { status: 409, error: "سال مالی بسته است." } as const;
      const invoice = await tx.purchaseInvoice.findFirst({ where: { id: input.data.invoiceId, organizationId: member.organizationId, supplierId: payment.partyId, fiscalYearId: payment.fiscalYearId, status: "ISSUED", date: { lte: payment.date } }, select: { id: true, lines: { select: { quantity: true, unitPrice: true, discountAmount: true, taxAmount: true } } } });
      if (!invoice) return { status: 404, error: "فاکتور خرید واجد شرایط پیدا نشد." } as const;
      const existing = await tx.purchasePaymentAllocation.findUnique({ where: { organizationId_paymentId_invoiceId: { organizationId: member.organizationId, paymentId: payment.id, invoiceId: invoice.id } }, select: { id: true, amount: true } });
      if (existing) return { status: 409, error: "این پرداخت قبلاً به فاکتور تخصیص یافته است." } as const;
      const [paymentSum, invoiceSum] = await Promise.all([
        tx.purchasePaymentAllocation.aggregate({ where: { organizationId: member.organizationId, paymentId: payment.id }, _sum: { amount: true } }),
        tx.purchasePaymentAllocation.aggregate({ where: { organizationId: member.organizationId, invoiceId: invoice.id }, _sum: { amount: true } }),
      ]);
      const sum = (value: { toFixed(dp: number): string } | null) => BigInt(value?.toFixed(0) ?? "0");
      const total = BigInt(calculateInvoice(invoice.lines.map((line) => ({ quantity: line.quantity.toFixed(3), unitPrice: line.unitPrice.toFixed(0), discountAmount: line.discountAmount.toFixed(0), taxAmount: line.taxAmount.toFixed(0) }))).totals.total);
      const amount = BigInt(input.data.amount);
      if (sum(paymentSum._sum.amount) + amount > BigInt(payment.amount.toFixed(0)) || sum(invoiceSum._sum.amount) + amount > total) return { status: 409, error: "مبلغ تخصیص از مانده پرداخت یا فاکتور بیشتر است." } as const;
      const allocation = await tx.purchasePaymentAllocation.create({ data: { organizationId: member.organizationId, supplierId: payment.partyId, paymentId: payment.id, invoiceId: invoice.id, amount: input.data.amount }, select: { id: true, amount: true } });
      await tx.purchaseAllocationRequest.create({ data: { organizationId: member.organizationId, requestKey: input.data.requestKey, paymentId: payment.id, invoiceId: invoice.id, amount: input.data.amount, allocationId: allocation.id } });
      return { status: 201, allocation: { id: allocation.id, amount: allocation.amount.toFixed(0) }, replay: false } as const;
    }, { isolationLevel: "Serializable" });
    if ("error" in result && result.error) return fail(result.error, result.status);
    return Response.json({ allocation: result.allocation, replay: result.replay }, { status: result.status, headers });
  } catch (error) {
    const contextError = organizationContextError(error);
    if (contextError) return contextError;
    if (error instanceof InvoiceCalculationError) return fail("مبالغ فاکتور معتبر نیستند.", 409);
    if (isTransactionConflict(error) || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) return fail("تغییر هم‌زمان رخ داد؛ دوباره تلاش کنید.", 409);
    console.error("Purchase payment allocation failed", error);
    return fail("تخصیص پرداخت انجام نشد.", 500);
  }
}
