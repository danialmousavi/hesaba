import { ReportHeading } from "../report-heading";
import { readOrganizationPage } from "@/lib/organization-page";
import Link from "next/link";
import { AccountReport } from "../account-report";

export const instant = false;

export default async function TrialBalancePage() {
  const { member, data: years } = await readOrganizationPage((tx, member) => tx.fiscalYear.findMany({ where: { organizationId: member.organizationId }, orderBy: { startDate: "desc" }, select: { id: true, name: true, status: true } }));
  return <section className="@container min-w-0 space-y-5 pb-24">
    <ReportHeading organization={member.organization.name} title="تراز آزمایشی" description="گردش و ماندهٔ مستقیم حساب‌ها بر اساس سندهای ثبت‌شده در سال مالی انتخاب‌شده."/>
    {years.length === 0 ? <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-7 text-slate-600">هنوز سال مالی ایجاد نشده است. <Link href="/dashboard/fiscal-years" className="font-semibold text-emerald-700 underline">مدیریت سال مالی</Link></div> : <AccountReport years={years} />}</section>;
}
