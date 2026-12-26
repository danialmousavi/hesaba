import "server-only";

import { operations, isOperation, requiresAdmin } from "./assistant-operations";
import { entryActions } from "./assistant-entry";
import { z } from "zod";
import type { OrganizationContext } from "@/lib/organization-context";
import { guardOrganizationRead, OrganizationContextError } from "@/lib/organization-context";
import { prisma } from "@/lib/prisma";
import { calculateInvoice } from "@/lib/invoice-calculation";

const id = z.string().cuid();
export const assistantWorkflowInputSchema = z.strictObject({
  action: z.enum([...entryActions, ...operations, "PARTY_ACCOUNT_LINK"]),
  partyId: id.optional(),
  fiscalYearId: id.optional(),
  purpose: z.enum(["RECEIVABLE", "PAYABLE"]).optional(),
});

type Option = { value: string; label: string; description?: string; remaining?: string };
type Field = { name: string; label: string; required: boolean; allowAgentChoice: boolean; options: Option[] };
const option = (value: string, label: string, description?: string): Option => ({ value, label, ...(description ? { description } : {}) });

/**
 * Supplies only real, organization-scoped choices for interactive assistant
 * forms. It performs no writes and deliberately does not let the LLM invent
 * identifiers or select a financial account without a user confirmation.
 */
export async function assistantWorkflow(context: OrganizationContext, input: z.infer<typeof assistantWorkflowInputSchema>) {
  return prisma.$transaction(async (tx) => {
    await guardOrganizationRead(tx, context);
    if (isOperation(input.action)) {
      if (requiresAdmin(input.action) && context.role !== "ADMIN") throw new OrganizationContextError(403,"این عملیات در اختیار مدیر سازمان است.");
      const organizationId=context.organizationId;
      const purchase=input.action==="PURCHASE";
      const invoice=purchase || input.action==="SALE";
      const journal=input.action==="JOURNAL";
      const members=input.action==="ROLE" || input.action==="REVOKE" ? await tx.membership.findMany({
        where:{organizationId,userId:{not:context.userId}},select:{id:true,role:true,user:{select:{name:true,email:true}}},orderBy:{createdAt:"asc"},
      }) : [];
      const organization=await tx.organization.findUniqueOrThrow({where:{id:organizationId},select:{id:true,name:true}});
      const year=await tx.fiscalYear.findFirst({where:{organizationId,status:"OPEN"},select:{id:true,name:true,startDate:true,endDate:true}});
      const parties=invoice ? await tx.party.findMany({
        where:{organizationId,isActive:true,...(purchase ? {isSupplier:true}:{isCustomer:true})},
        select:{id:true,name:true,phone:true,email:true},orderBy:{name:"asc"},
      }) : [];
      const products=invoice ? await tx.product.findMany({where:{organizationId,isActive:true},select:{
        id:true,name:true,code:true,unit:true,salePrice:true,purchasePrice:true,
      },orderBy:{name:"asc"}}) : [];
      const accounts=purchase || journal || input.action==="ACCOUNT" ? await tx.ledgerAccount.findMany({
        where:{organizationId,isActive:true,...(purchase ? {type:{in:["ASSET" as const,"EXPENSE" as const]},children:{none:{}},partyLinks:{none:{}}} : {})},
        select:{id:true,name:true,code:true,type:true},orderBy:{code:"asc"},
      }) : [];
      const last=journal && year ? await tx.journalEntry.aggregate({where:{organizationId,fiscalYearId:year.id},_max:{number:true}}) : null;
      return {action:input.action, organization,year,number:(last?._max.number??0)+1,
        members:members.map(m=>({...option(m.id,m.user.name,m.user.email),role:m.role})),
        parties:parties.map(p=>option(p.id,p.name,p.phone||p.email||p.id.slice(-6))),
        products:products.map(p=>({...option(p.id,p.name,p.code+" · "+p.unit),price:(purchase?p.purchasePrice:p.salePrice)?.toFixed(0)??""})),
        accounts:accounts.map(a=>({...option(a.id,a.code+" — "+a.name),type:a.type}))};
    }
    if (input.action === "CREATE_PARTY") return { action: input.action, title: "ثبت شخص", description: "اطلاعات شخص را وارد کنید. پس از بازبینی، ثبت فقط با تأیید شما انجام می‌شود.", fields: [
      { name: "name", label: "نام شخص", required: true, allowAgentChoice: false, options: [] },
      { name: "role", label: "نوع شخص", required: true, allowAgentChoice: false, options: [option("CUSTOMER", "مشتری"), option("SUPPLIER", "تأمین‌کننده"), option("BOTH", "مشتری و تأمین‌کننده")] },
      { name: "phone", label: "تلفن (اختیاری)", required: false, allowAgentChoice: false, options: [] },
      { name: "email", label: "ایمیل (اختیاری)", required: false, allowAgentChoice: false, options: [] },
      { name: "address", label: "نشانی (اختیاری)", required: false, allowAgentChoice: false, options: [] },
    ] satisfies Field[], next: "COLLECT_AND_CONFIRM" };
    if (input.action === "CREATE_PRODUCT") return { action: input.action, title: "ثبت کالا یا خدمت", description: "مشخصات کالا یا خدمت را وارد کنید. کد کالا در سازمان یکتا است و ثبت فقط پس از تأیید شما انجام می‌شود.", fields: [
      { name: "code", label: "کد", required: true, allowAgentChoice: false, options: [] },
      { name: "name", label: "نام", required: true, allowAgentChoice: false, options: [] },
      { name: "type", label: "نوع", required: true, allowAgentChoice: false, options: [option("GOODS", "کالا"), option("SERVICE", "خدمت")] },
      { name: "unit", label: "واحد", required: true, allowAgentChoice: false, options: [] },
      { name: "salePrice", label: "قیمت فروش (ریال)", required: true, allowAgentChoice: false, options: [] },
      { name: "purchasePrice", label: "قیمت خرید (اختیاری، ریال)", required: false, allowAgentChoice: false, options: [] },
      { name: "description", label: "توضیح (اختیاری)", required: false, allowAgentChoice: false, options: [] },
    ] satisfies Field[], next: "COLLECT_AND_CONFIRM" };
    const years = await tx.fiscalYear.findMany({ where: { organizationId: context.organizationId, status: "OPEN" }, orderBy: { startDate: "desc" }, select: { id: true, name: true, startDate: true, endDate: true } });
    const yearOptions = years.map((year) => option(year.id, year.name, `${year.startDate.toISOString().slice(0, 10)} تا ${year.endDate.toISOString().slice(0, 10)}`));

    if (input.action === "PARTY_ACCOUNT_LINK") {
      const purpose = input.purpose;
      const parties = await tx.party.findMany({ where: { organizationId: context.organizationId, isActive: true, ...(purpose === "RECEIVABLE" ? { isCustomer: true } : purpose === "PAYABLE" ? { isSupplier: true } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true, isCustomer: true, isSupplier: true } });
      const accounts = purpose ? await tx.ledgerAccount.findMany({ where: { organizationId: context.organizationId, isActive: true, type: purpose === "RECEIVABLE" ? "ASSET" : "LIABILITY", children: { none: {} }, partyLinks: { none: {} }, journalLines: { none: {} } }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }) : [];
      const fields: Field[] = [
        { name: "purpose", label: "نوع حساب شخص", required: true, allowAgentChoice: false, options: [option("RECEIVABLE", "حساب دریافتنی"), option("PAYABLE", "حساب پرداختنی")] },
        { name: "partyId", label: "شخص", required: true, allowAgentChoice: true, options: parties.map((party) => option(party.id, party.name, party.isCustomer && party.isSupplier ? "مشتری و تأمین‌کننده" : party.isCustomer ? "مشتری" : "تأمین‌کننده")) },
        { name: "accountId", label: "حساب قابل اتصال", required: true, allowAgentChoice: true, options: accounts.map((account) => option(account.id, `${account.code} — ${account.name}`)) },
      ];
      return { action: input.action, title: "اتصال حساب دریافتنی یا پرداختنی", description: purpose ? "حساب‌های قابل اتصالِ استفاده‌نشده نشان داده شده‌اند. تغییر نهایی نیازمند تأیید مدیر است." : "ابتدا نوع حساب را انتخاب کنید تا فهرست اشخاص و حساب‌های مجاز نمایش داده شود.", fields, next: purpose ? "CONFIRM_PARTY_ACCOUNT_LINK" : "CHOOSE_PURPOSE" };
    }

    if (input.action === "INCOME" || input.action === "EXPENSE") {
      const income = input.action === "INCOME";
      const category = income ? "REVENUE" : "EXPENSE";
      const accounts = await tx.ledgerAccount.findMany({
        where: { organizationId:context.organizationId, isActive:true, children:{none:{}},
          OR:[{type:category},{type:"ASSET",partyLinks:{none:{}}}] },
        select:{id:true,code:true,name:true,type:true}, orderBy:{code:"asc"},
      });
      const choices = (type:string) => accounts.filter(a=>a.type===type).map(a=>option(a.id,a.code+" — "+a.name));
      return {action:input.action, title:income ? "پیش‌نویس درآمد" : "پیش‌نویس هزینه",
        description:"پس از تأیید فقط پیش‌نویس ایجاد می‌شود. ثبت نهایی در بخش درآمد و هزینه انجام می‌شود.",
        fields:[
          {name:"fiscalYearId",label:"سال مالی",required:true,allowAgentChoice:true,options:yearOptions},
          {name:"categoryAccountId",label:income?"حساب درآمد":"حساب هزینه",required:true,allowAgentChoice:true,options:choices(category)},
          {name:"settlementAccountId",label:"حساب تسویه",required:true,allowAgentChoice:true,options:choices("ASSET")},
          {name:"method",label:"روش پرداخت",required:true,allowAgentChoice:false,options:[option("CASH","نقدی"),option("BANK_TRANSFER","انتقال بانکی"),option("OTHER","سایر")]},
        ] satisfies Field[], next:"COLLECT_AND_CONFIRM"};
    }

    const isReceipt = input.action === "RECEIPT";
    const partyWhere = { organizationId: context.organizationId, isActive: true, ...(isReceipt ? { isCustomer: true } : { isSupplier: true }), accountLinks: { some: { purpose: isReceipt ? "RECEIVABLE" : "PAYABLE" } } } as const;
    const [parties, settlementAccounts] = await Promise.all([
      tx.party.findMany({ where: partyWhere, orderBy: { name: "asc" }, select: { id: true, name: true, phone: true, email: true } }),
      tx.ledgerAccount.findMany({ where: { organizationId: context.organizationId, isActive: true, type: "ASSET", children: { none: {} }, partyLinks: { none: {} } }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    ]);
    const fields: Field[] = [
      { name: "fiscalYearId", label: "سال مالی", required: true, allowAgentChoice: true, options: yearOptions },
      { name: "partyId", label: isReceipt ? "مشتری" : "تأمین‌کننده", required: true, allowAgentChoice: true, options: parties.map((party) => option(party.id, party.name, party.phone || party.email || party.id.slice(-6))) },
      { name: "settlementAccountId", label: "حساب تسویه", required: true, allowAgentChoice: true, options: settlementAccounts.map((account) => option(account.id, `${account.code} — ${account.name}`)) },
      { name: "method", label: "روش پرداخت", required: true, allowAgentChoice: false, options: [option("CASH", "نقدی"), option("BANK_TRANSFER", "انتقال بانکی"), option("OTHER", "سایر")] },
    ];

    if (isReceipt && input.partyId) {
      const invoices = await tx.invoice.findMany({ where: { organizationId: context.organizationId, customerId: input.partyId, status: "ISSUED", ...(input.fiscalYearId ? { fiscalYearId: input.fiscalYearId } : {}) }, orderBy: [{ date: "asc" }, { number: "asc" }], select: { id: true, number: true, date: true, lines: { select: { quantity: true, unitPrice: true, discountAmount: true, taxAmount: true } }, allocations: { where: { payment: { status: "POSTED", type: "RECEIPT" } }, select: { amount: true } } } });
      const invoiceOptions = invoices.flatMap((invoice) => {
        const total = BigInt(calculateInvoice(invoice.lines.map((line) => ({ quantity: line.quantity.toFixed(3), unitPrice: line.unitPrice.toFixed(0), discountAmount: line.discountAmount.toFixed(0), taxAmount: line.taxAmount.toFixed(0) }))).totals.total);
        const paid = invoice.allocations.reduce((sum, allocation) => sum + BigInt(allocation.amount.toFixed(0)), 0n);
        const remaining = total - paid;
        return remaining > 0n ? [{ remaining:remaining.toString(), ...option(invoice.id, `فاکتور شماره ${invoice.number}`, `مانده: ${remaining.toLocaleString("fa-IR")} ریال`) }] : [];
      });
      fields.push({ name: "allocations", label: "فاکتورهای قابل تخصیص", required: true, allowAgentChoice: true, options: invoiceOptions });
    }
    return { action: input.action, title: isReceipt ? "ثبت دریافت از مشتری" : "ثبت پرداخت به تأمین‌کننده", description: isReceipt ? "پس از انتخاب مشتری، فاکتورهای باز او برای تخصیص نمایش داده می‌شوند. مبلغ و تخصیص‌ها پیش از ثبت نهایی بررسی می‌شوند." : "پرداخت پس از تکمیل مبلغ و تأیید شما ثبت می‌شود. تخصیص پرداخت به فاکتورهای خرید در مرحلهٔ بعد انجام می‌شود.", fields, next: isReceipt && !input.partyId ? "CHOOSE_CUSTOMER" : "COLLECT_AMOUNT_AND_CONFIRM" };
  }, { isolationLevel: "RepeatableRead" });
}
