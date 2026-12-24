import { readOrganizationPage } from "@/lib/organization-page";
import { Parties } from "./parties";

export const instant = false;

export default async function PartiesPage() {
  const { member } = await readOrganizationPage(async () => null);
  return <Parties organization={member.organization.name} canCreate={member.role !== "VIEWER"} canManageAccounts={member.role === "ADMIN"} />;
}
