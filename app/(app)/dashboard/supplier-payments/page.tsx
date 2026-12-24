import { readOrganizationPage } from "@/lib/organization-page";
import { Settlements } from "../settlements/settlements";

export const instant = false;

export default async function SupplierPaymentsPage() {
  const { member, data: [year, parties, accounts] } = await readOrganizationPage((tx, member) => Promise.all([
    tx.fiscalYear.findFirst({ where: { organizationId: member.organizationId, status: "OPEN" }, select: { id: true, name: true, startDate: true, endDate: true } }),
    tx.party.findMany({ where: { organizationId: member.organizationId, isActive: true, isSupplier: true }, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, accountLinks: { where: { purpose: "PAYABLE" }, select: { account: { select: { id: true, code: true, name: true, isActive: true, children: { select: { id: true }, take: 1 } } } } } } }),
    tx.ledgerAccount.findMany({ where: { organizationId: member.organizationId, isActive: true, type: "ASSET", children: { none: {} }, partyLinks: { none: {} } }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
  ]));
  const suppliers = parties.map(({ id, name, accountLinks }) => { const account = accountLinks[0]?.account; return { id, name, linked: account ? { id: account.id, code: account.code, name: account.name, isActive: account.isActive, hasChildren: account.children.length > 0 } : null }; });
  return <Settlements organization={member.organization.name} incoming={false} storageKey={`hesaba-supplier-payment:${member.userId}:${member.organizationId}`} year={year ? { ...year, startDate: year.startDate.toISOString().slice(0, 10), endDate: year.endDate.toISOString().slice(0, 10) } : null} parties={suppliers} accounts={accounts} canWrite={member.role !== "VIEWER"} />;
}
