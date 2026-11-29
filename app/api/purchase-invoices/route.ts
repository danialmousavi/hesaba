import { purchaseInvoiceInput } from "@/lib/purchase-invoice-input";
import { guardOrganizationRead, guardOrganizationWrite, organizationContext, organizationContextError } from "@/lib/organization-context";
import { prisma } from "@/lib/prisma";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const context = await organizationContext(request, 403);
    const invoices = await prisma.$transaction(async (tx) => {
      await guardOrganizationRead(tx, context);
      return tx.purchaseInvoice.findMany({ where: { organizationId: context.organizationId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100, select: { id: true, fiscalYearId: true, supplierId: true, supplierReference: true, date: true, status: true, supplier: { select: { name: true } } } });
    }, { isolationLevel: "RepeatableRead" });
    return Response.json({ invoices }, { headers });
  } catch (error) {
    return organizationContextError(error) ?? Response.json({ error: "دریافت فاکتورهای خرید انجام نشد." }, { status: 500, headers });
  }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403, headers });
  try {
    const context = await organizationContext(request, 403);
    if (context.role === "VIEWER") return Response.json({ error: "اجازه ثبت پیش‌نویس ندارید." }, { status: 403, headers });
    const parsed = purchaseInvoiceInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "اطلاعات فاکتور خرید معتبر نیست." }, { status: 400, headers });
    const input = parsed.data, date = new Date(`${input.date}T00:00:00.000Z`);
    const invoice = await prisma.$transaction(async (tx) => {
      await guardOrganizationWrite(tx, context, request, ["ADMIN", "ACCOUNTANT"]);
      const year = await tx.fiscalYear.findFirst({ where: { id: input.fiscalYearId, organizationId: context.organizationId, status: "OPEN", startDate: { lte: date }, endDate: { gte: date } }, select: { id: true } });
      const supplier = await tx.party.findFirst({ where: { id: input.supplierId, organizationId: context.organizationId, isSupplier: true, isActive: true }, select: { id: true } });
      const productIds = [...new Set(input.lines.map((line) => line.productId))];
      const accountIds = [...new Set(input.lines.map((line) => line.debitAccountId).concat(input.taxAccountId ? [input.taxAccountId] : []))];
      const products = await tx.product.findMany({ where: { organizationId: context.organizationId, id: { in: productIds }, isActive: true }, select: { id: true, name: true } });
      const accounts = await tx.ledgerAccount.findMany({ where: { organizationId: context.organizationId, id: { in: accountIds }, isActive: true, type: { in: ["ASSET", "EXPENSE"] }, children: { none: {} }, partyLinks: { none: {} } }, select: { id: true } });
      if (!year || !supplier || products.length !== productIds.length || accounts.length !== accountIds.length) return null;
      const names = new Map(products.map((product) => [product.id, product.name]));
      return tx.purchaseInvoice.create({ data: { organizationId: context.organizationId, fiscalYearId: input.fiscalYearId, supplierId: input.supplierId, supplierReference: input.supplierReference, date, description: input.description || null, taxAccountId: input.taxAccountId, lines: { create: input.lines.map((line, index) => ({ ...line, position: index + 1, productName: names.get(line.productId)! })) } }, select: { id: true, status: true } });
    }, { isolationLevel: "Serializable" });
    if (!invoice) return Response.json({ error: "سال مالی، تأمین‌کننده، کالا یا حساب معتبر و فعال نیست." }, { status: 400, headers });
    return Response.json({ invoice }, { status: 201, headers });
  } catch (error) {
    console.error("Purchase invoice draft creation failed", error);
    return organizationContextError(error) ?? Response.json({ error: "ثبت پیش‌نویس خرید انجام نشد." }, { status: 500, headers });
  }
}
