import { presentationEnabled } from "@/lib/presentation";
import { readOrganizationPage } from "@/lib/organization-page";
import { AssistantWorkspace } from "./assistant-workspace";

export const instant = false;

export default async function AssistantPage() {
  const { member, data: years } = await readOrganizationPage((tx, context) => tx.fiscalYear.findMany({
    where: { organizationId: context.organizationId },
    orderBy: { startDate: "desc" },
    select: { id: true, name: true, status:true, startDate: true, endDate: true },
  }));
  return <section>
    <p className="text-sm font-semibold text-emerald-700">فضای کاری · {member.organization.name}</p>
    <h1 className="mt-3 font-modam text-3xl font-bold">دستیار هوشمند حسابا</h1>
    <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">راهنمای برنامه را از مدل محلی بپرسید یا گزارش بگیرید. ثبت عملیات به تأیید شما نیاز دارد.</p>
    <AssistantWorkspace demo={presentationEnabled()} organizationId={member.organizationId} key={member.organizationId} years={years.map((year) => ({ ...year, startDate: year.startDate.toISOString().slice(0, 10), endDate: year.endDate.toISOString().slice(0, 10) }))} canDraft={member.role !== "VIEWER"} canLinkAccounts={member.role === "ADMIN"} />
  </section>;
}
