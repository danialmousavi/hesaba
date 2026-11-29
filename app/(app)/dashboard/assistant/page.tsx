import { readOrganizationPage } from "@/lib/organization-page";
import { AssistantWorkspace } from "./assistant-workspace";

export const instant = false;

export default async function AssistantPage() {
  const { member, data: years } = await readOrganizationPage((tx, context) => tx.fiscalYear.findMany({
    where: { organizationId: context.organizationId, status: "OPEN" },
    orderBy: { startDate: "desc" },
    select: { id: true, name: true, startDate: true, endDate: true },
  }));
  return <section>
    <p className="text-sm font-semibold text-emerald-700">دستیار هوشمند · {member.organization.name}</p>
    <h1 className="mt-3 font-modam text-3xl font-bold">پیش‌نویس با دستیار محلی</h1>
    <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">درخواست را به فارسی بنویسید. دستیار فقط یک پیش‌نویس پیشنهاد می‌کند؛ تا زمانی که آن را جداگانه تأیید نکنید، هیچ فاکتور یا عملیات مالی ثبت نمی‌شود.</p>
    <AssistantWorkspace years={years.map((year) => ({ ...year, startDate: year.startDate.toISOString().slice(0, 10), endDate: year.endDate.toISOString().slice(0, 10) }))} canDraft={member.role !== "VIEWER"} canLinkAccounts={member.role === "ADMIN"} />
  </section>;
}
