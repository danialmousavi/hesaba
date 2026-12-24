import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { calculateInvoice, InvoiceCalculationError } from "@/lib/invoice-calculation";
import { lockJournalAccounts, markPartyAccountsUsed } from "@/lib/journal-account-locks";
import { guardOrganizationWrite, organizationContext, organizationContextError } from "@/lib/organization-context";
import { isTransactionConflict } from "@/lib/prisma-errors";
import { prisma } from "@/lib/prisma";

const headers = { "Cache-Control": "private, no-store" };
const reply = (error: string, status: number) => Response.json({ error }, { status, headers });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply("مبدأ درخواست معتبر نیست.", 403);
  try {
    const member = await organizationContext(request, 403);
    if (member.role === "VIEWER") return reply("اجازه ثبت فاکتور خرید ندارید.", 403);
    const id = z.string().cuid().safeParse((await params).id);
    if (!id.success) return reply("شناسه فاکتور معتبر نیست.", 400);
    const result = await prisma.$transaction(async (tx) => {
      await guardOrganizationWrite(tx, member, request, ["ADMIN", "ACCOUNTANT"]);
      const initial = await tx.purchaseInvoice.findFirst({ where: { id: id.data, organizationId: member.organizationId }, select: { fiscalYearId: true } });
      if (!initial) return { status: 404, error: "فاکتور خرید پیدا نشد." } as const;
      await tx.$queryRaw`SELECT id FROM "FiscalYear" WHERE id = ${initial.fiscalYearId} AND "organizationId" = ${member.organizationId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "PurchaseInvoice" WHERE id = ${id.data} AND "organizationId" = ${member.organizationId} FOR UPDATE`;
      const invoice = await tx.purchaseInvoice.findFirst({ where: { id: id.data, organizationId: member.organizationId }, include: { fiscalYear: true, lines: { orderBy: { position: "asc" } } } });
      if (!invoice) return { status: 404, error: "فاکتور خرید پیدا نشد." } as const;
      if (invoice.status !== "DRAFT") return { status: 409, error: "فاکتور قبلاً ثبت شده است." } as const;
      if (invoice.fiscalYear.status !== "OPEN" || invoice.date < invoice.fiscalYear.startDate || invoice.date > invoice.fiscalYear.endDate) return { status: 409, error: "سال مالی بسته است یا تاریخ معتبر نیست." } as const;
      const calculation = calculateInvoice(invoice.lines.map((line) => ({ quantity: line.quantity.toFixed(3), unitPrice: line.unitPrice.toFixed(0), discountAmount: line.discountAmount.toFixed(0), taxAmount: line.taxAmount.toFixed(0) })));
      const total = BigInt(calculation.totals.total), tax = BigInt(calculation.totals.taxAmount);
      if (total <= 0n || (tax > 0n && !invoice.taxAccountId)) return { status: 400, error: "مبلغ یا حساب مالیات معتبر نیست." } as const;
      const link = await tx.partyAccount.findFirst({ where: { organizationId: member.organizationId, partyId: invoice.supplierId, purpose: "PAYABLE" }, select: { accountId: true } });
      if (!link) return { status: 409, error: "حساب پرداختنی تأمین‌کننده مشخص نیست." } as const;
      const expectedPayable = request.headers.get("x-expected-payable-id");
      if (expectedPayable && expectedPayable !== link.accountId) return { status: 409, error: "حساب پرداختنی تغییر کرده است. پیش‌نمایش را دوباره بررسی کنید." } as const;
      const debitIds = [...new Set(invoice.lines.map((line) => line.debitAccountId).concat(invoice.taxAccountId ? [invoice.taxAccountId] : []))];
      if (debitIds.includes(link.accountId)) return { status: 400, error: "حساب پرداختنی باید از حساب‌های خرید و مالیات متفاوت باشد." } as const;
      const accountIds = [...debitIds, link.accountId];
      if (!await lockJournalAccounts(tx, member.organizationId, accountIds)) return { status: 409, error: "حساب یا شخص مرتبط معتبر و فعال نیست." } as const;
      const supplier = await tx.party.findFirst({ where: { id: invoice.supplierId, organizationId: member.organizationId, isSupplier: true, isActive: true }, select: { name: true } });
      const currentLink = await tx.partyAccount.findFirst({ where: { organizationId: member.organizationId, partyId: invoice.supplierId, purpose: "PAYABLE", accountId: link.accountId }, select: { id: true } });
      const accounts = await tx.ledgerAccount.findMany({ where: { organizationId: member.organizationId, id: { in: accountIds }, isActive: true }, select: { id: true, type: true, children: { select: { id: true }, take: 1 }, partyLinks: { select: { id: true }, take: 1 } } });
      const payable = accounts.find((account) => account.id === link.accountId);
      if (!supplier || !currentLink || payable?.type !== "LIABILITY" || payable.children.length || debitIds.some((accountId) => { const account = accounts.find((item) => item.id === accountId); return !account || !["ASSET", "EXPENSE"].includes(account.type) || account.children.length || account.partyLinks.length; })) return { status: 409, error: "تأمین‌کننده یا حساب‌ها معتبر و فعال نیستند." } as const;
      const productIds = [...new Set(invoice.lines.map((line) => line.productId))].sort();
      if (!productIds.length) return { status: 400, error: "فاکتور قلمی ندارد." } as const;
      await tx.$queryRaw`SELECT id FROM "Product" WHERE "organizationId" = ${member.organizationId} AND id IN (${Prisma.join(productIds)}) ORDER BY id FOR UPDATE`;
      if (await tx.product.count({ where: { organizationId: member.organizationId, id: { in: productIds }, isActive: true } }) !== productIds.length) return { status: 409, error: "کالا یا خدمت غیرفعال شده است." } as const;
      const debits = new Map<string, bigint>();
      invoice.lines.forEach((line, index) => debits.set(line.debitAccountId, (debits.get(line.debitAccountId) ?? 0n) + BigInt(calculation.lines[index].taxableAmount)));
      if (tax > 0n && invoice.taxAccountId) debits.set(invoice.taxAccountId, (debits.get(invoice.taxAccountId) ?? 0n) + tax);
      const max = await tx.journalEntry.aggregate({ where: { organizationId: member.organizationId, fiscalYearId: invoice.fiscalYearId }, _max: { number: true } });
      const number = (max._max.number ?? 0) + 1;
      if (number > 2147483647) return { status: 409, error: "شماره سند جدید در دسترس نیست." } as const;
      const lines = [...debits].filter(([, value]) => value > 0n).map(([accountId, value]) => ({ accountId, debit: value.toString(), credit: "0" }));
      lines.push({ accountId: link.accountId, debit: "0", credit: total.toString() });
      const entry = await tx.journalEntry.create({ data: { organizationId: member.organizationId, fiscalYearId: invoice.fiscalYearId, number, date: invoice.date, description: `فاکتور خرید ${invoice.supplierReference} — ${supplier.name}`, lines: { create: lines } }, select: { id: true } });
      await markPartyAccountsUsed(tx, member.organizationId, accountIds);
      await tx.journalEntry.update({ where: { id: entry.id }, data: { status: "POSTED" } });
      await tx.journalEvent.create({ data: { organizationId: member.organizationId, entryId: entry.id, actorId: member.userId, actorName: member.userName, action: "POSTED" } });
      await tx.purchaseInvoice.update({ where: { id: invoice.id }, data: { status: "ISSUED", journalEntryId: entry.id } });
      return { status: 200, invoiceId: invoice.id, journal: { id: entry.id, number } } as const;
    }, { isolationLevel: "Serializable" });
    if ("error" in result && result.error) return reply(result.error, result.status);
    return Response.json(result, { headers });
  } catch (error) {
    const contextError = organizationContextError(error);
    if (contextError) return contextError;
    if (error instanceof InvoiceCalculationError) return reply("مبالغ فاکتور معتبر نیستند.", 400);
    if (isTransactionConflict(error) || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) return reply("تغییر هم‌زمان رخ داد؛ دوباره تلاش کنید.", 409);
    console.error("Purchase invoice posting failed", error);
    return reply("ثبت فاکتور خرید انجام نشد.", 500);
  }
}
