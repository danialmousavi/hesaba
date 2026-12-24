import { readOrganizationPage } from "@/lib/organization-page";
import { Products } from "./products";

export const instant = false;

export default async function ProductsPage() {
  const { member } = await readOrganizationPage(async () => null);
  return <Products organization={member.organization.name} canCreate={member.role !== "VIEWER"} />;
}
