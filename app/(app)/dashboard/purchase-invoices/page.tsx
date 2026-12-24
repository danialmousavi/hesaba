import { readOrganizationPage } from "@/lib/organization-page";
import { Invoices } from "../invoices/invoices";

export const instant = false;

export default async function PurchaseInvoicesPage() {
  const { member, data: [years, suppliers, products, accounts] } = await readOrganizationPage((tx, { organizationId }) => Promise.all([
    tx.fiscalYear.findMany({ where: { organizationId }, orderBy: { startDate: "desc" },
      select: { id: true, name: true, startDate: true, endDate: true, status: true } }),
    tx.party.findMany({ where: { organizationId, isSupplier: true, isActive: true },
      orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    tx.product.findMany({ where: { organizationId, isActive: true }, orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, unit: true, code: true, purchasePrice: true } }),
    tx.ledgerAccount.findMany({ where: { organizationId, isActive: true, type: { in: ["ASSET", "EXPENSE"] },
      children: { none: {} }, partyLinks: { none: {} } }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
  ]));
  return <Invoices organization={member.organization.name} canWrite={member.role !== "VIEWER"}
    years={years.map(year => ({ ...year, startDate: year.startDate.toISOString().slice(0, 10), endDate: year.endDate.toISOString().slice(0, 10) }))}
    products={products.map(({ purchasePrice, ...product }) => ({ ...product, price: purchasePrice?.toFixed(0) ?? "" }))}
    purchase suppliers={suppliers} accounts={accounts} />;
}
