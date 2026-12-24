import { readOrganizationPage } from "@/lib/organization-page";
import { Transactions } from "./transactions";

export const instant = false;

export default async function TransactionsPage() {
  const { member, data: [years, accountRows] } = await readOrganizationPage((tx, member) => Promise.all([
    tx.fiscalYear.findMany({ where: { organizationId: member.organizationId }, orderBy: { startDate: "desc" }, select: { id: true, name: true, status: true, startDate: true, endDate: true } }),
    tx.ledgerAccount.findMany({ where: { organizationId: member.organizationId, isActive: true }, orderBy: { code: "asc" }, select: { id: true, name: true, code: true, type: true, children: { select: { id: true }, take: 1 }, partyLinks: { select: { id: true }, take: 1 } } }),
  ]));
  const accounts = accountRows.filter((account) => account.children.length === 0).map(({ id, name, code, type, partyLinks }) => ({ id, name, code, type, assignedToParty: partyLinks.length > 0 }));
  const serializedYears = years.map((year) => ({ ...year, startDate: year.startDate.toISOString().slice(0, 10), endDate: year.endDate.toISOString().slice(0, 10) }));
  return <Transactions organization={member.organization.name} years={serializedYears} accounts={accounts} canWrite={member.role !== "VIEWER"} />;
}
