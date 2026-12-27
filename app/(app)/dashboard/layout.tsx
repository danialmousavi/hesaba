import { presentationEnabled } from "@/lib/presentation";
import { PresentationGuide } from "./presentation-guide";
import { Workspace } from "./workspace";
import { SignOutButton } from "./sign-out-button";
import { activeOrganizationTestEnabled } from "@/lib/active-organization";
import { OrganizationPicker } from "../organization-picker";
import { AssistantLauncher } from "../assistant-launcher";
import { readOrganizationPage } from "@/lib/organization-page";
import { connection } from "next/server";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const enabled = activeOrganizationTestEnabled();
  const { member } = await readOrganizationPage(async () => null);
  const organizationId = member.organizationId;
  const date = new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "full", timeZone: "Asia/Tehran",
  }).format(new Date());

  return (
    <div data-active-organization-id={organizationId}>
      <Workspace
        date={date}
        canWrite={member.role !== "VIEWER"}
        organizationPicker={enabled ? <OrganizationPicker /> : null}
        signOut={<SignOutButton />}
      >
        {presentationEnabled() && <PresentationGuide />}
        {children}
      </Workspace>
      <AssistantLauncher />
    </div>
  );
}
