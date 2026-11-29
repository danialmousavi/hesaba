import { z } from "zod";
import { guardOrganizationWrite, organizationContext, organizationContextError } from "@/lib/organization-context";
import { isTransactionConflict } from "@/lib/prisma-errors";
import { prisma } from "@/lib/prisma";

const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
const bodySchema = z.strictObject({ reason: z.string().trim().min(3).max(500) });

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string; allocationId: string }> }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return fail("مبدأ درخواست معتبر نیست.", 403);
  try {
    const member = await organizationContext(request, 403);
    if (member.role === "VIEWER") return fail("اجازه رفع تخصیص ندارید.", 403);
    const ids = z.strictObject({ id: z.string().cuid(), allocationId: z.string().cuid() }).safeParse(await params);
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!ids.success || !body.success) return fail("شناسه یا دلیل رفع تخصیص معتبر نیست.", 400);
    const result = await prisma.$transaction(async (tx) => {
      await guardOrganizationWrite(tx, member, request, ["ADMIN", "ACCOUNTANT"]);
      const initial = await tx.payment.findFirst({ where: { id: ids.data.id, organizationId: member.organizationId, type: "PAYMENT", status: "POSTED" }, select: { fiscalYearId: true } });
      if (!initial) return { status: 404, error: "پرداخت پیدا نشد." } as const;
      await tx.$queryRaw`SELECT id FROM "FiscalYear" WHERE id = ${initial.fiscalYearId} AND "organizationId" = ${member.organizationId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${ids.data.id} AND "organizationId" = ${member.organizationId} FOR UPDATE`;
      const payment = await tx.payment.findFirst({ where: { id: ids.data.id, organizationId: member.organizationId, type: "PAYMENT", status: "POSTED" }, select: { id: true, fiscalYear: { select: { status: true } } } });
      if (!payment) return { status: 404, error: "پرداخت پیدا نشد." } as const;
      if (payment.fiscalYear.status !== "OPEN") return { status: 409, error: "سال مالی بسته است." } as const;
      const allocation = await tx.purchasePaymentAllocation.findFirst({ where: { id: ids.data.allocationId, organizationId: member.organizationId, paymentId: payment.id }, select: { id: true, supplierId: true, invoiceId: true, amount: true } });
      if (!allocation) return { status: 404, error: "تخصیص پیدا نشد." } as const;
      await tx.$queryRaw`SELECT id FROM "PurchaseInvoice" WHERE id = ${allocation.invoiceId} AND "organizationId" = ${member.organizationId} FOR UPDATE`;
      await tx.purchaseAllocationEvent.create({ data: { organizationId: member.organizationId, allocationId: allocation.id, paymentId: payment.id, invoiceId: allocation.invoiceId, supplierId: allocation.supplierId, amount: allocation.amount, action: "REMOVED", reason: body.data.reason, actorId: member.userId, actorName: member.userName } });
      await tx.purchasePaymentAllocation.delete({ where: { id: allocation.id } });
      return { status: 200 } as const;
    }, { isolationLevel: "Serializable" });
    if ("error" in result && result.error) return fail(result.error, result.status);
    return Response.json({ removed: true }, { headers });
  } catch (error) {
    const contextError = organizationContextError(error);
    if (contextError) return contextError;
    if (isTransactionConflict(error)) return fail("تغییر هم‌زمان رخ داد؛ دوباره تلاش کنید.", 409);
    console.error("Purchase allocation removal failed", error);
    return fail("رفع تخصیص انجام نشد.", 500);
  }
}
