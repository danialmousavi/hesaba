import { readOrganizationPage } from "@/lib/organization-page";
import { AccountControls } from "./account-controls";

export const instant = false;

export default async function AccountsPage() {
  const { member, data: accounts } = await readOrganizationPage((tx, member) => tx.ledgerAccount.findMany({ where: { organizationId: member.organizationId }, orderBy: { code: "asc" }, select: { id: true, parentId: true, code: true, name: true, type: true, isActive: true } }));
  return <AccountControls accounts={accounts} organization={member.organization.name} admin={member.role === "ADMIN"} />;
}
