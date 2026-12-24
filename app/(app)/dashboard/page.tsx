import { ArrowLeft, CalendarDays, FolderTree, Package, UsersRound } from "lucide-react";
import { readOrganizationPage } from "@/lib/organization-page";
import Link from "next/link";
import { DashboardSummary } from "./dashboard-summary";

export const instant = false;

export default async function DashboardPage() {
  const { member: membership, data: [years, cashAccounts] } = await readOrganizationPage((tx, membership) => Promise.all([
    tx.fiscalYear.findMany({ where: { organizationId: membership.organizationId }, orderBy: { startDate: "desc" }, select: { id: true, name: true, status: true, startDate: true, endDate: true } }),
    tx.ledgerAccount.findMany({ where: { organizationId: membership.organizationId, type: "ASSET", children: { none: {} }, partyLinks: { none: {} } }, orderBy: [{ code: "asc" }, { id: "asc" }], select: { id: true, code: true, name: true, isActive: true } }),
  ]));
  if (!years.length) {
    const admin = membership.role === "ADMIN";
    return <section className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-3xl bg-[#102b30] p-6 text-white sm:p-9">
        <p className="text-sm text-emerald-200 wrap-anywhere">{membership.organization.name}</p>
        <h1 className="mt-3 font-modam text-2xl font-bold sm:text-3xl">به حسابا خوش آمدید</h1>
        <p className="mt-3 max-w-xl text-sm leading-7 text-slate-200">
          {admin ? "برای شروع، تاریخ آغاز و پایان اولین سال مالی را تعیین کنید. پس از ثبت عملیات، گزارش‌ها و نمودارها اینجا نمایش داده می‌شوند."
            : "هنوز سال مالی برای این سازمان تعریف نشده است. برای شروع از مدیر سازمان بخواهید سال مالی را ایجاد کند."}
        </p>
        <Link href="/dashboard/fiscal-years" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-300 px-4 py-3 text-sm font-bold text-emerald-950 hover:bg-emerald-200">
          <CalendarDays size={18} />{admin ? "ایجاد اولین سال مالی" : "مشاهده سال‌های مالی"}<ArrowLeft size={16} />
        </Link>
      </div>
      <h2 className="font-modam text-xl font-bold">اطلاعات پایه کسب‌وکار</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { title: "حساب‌ها", text: "بانک، صندوق، درآمد و هزینه", icon: FolderTree, href: "/dashboard/accounts" },
          { title: "اشخاص", text: "مشتریان و تأمین‌کنندگان", icon: UsersRound, href: "/dashboard/parties" },
          { title: "کالا و خدمات", text: "اقلام فاکتور و قیمت فروش", icon: Package, href: "/dashboard/products" },
        ].map(({ href, title, icon: Icon, text }) =>
          <Link key={href} href={href} className="hs-panel hover:border-emerald-500">
            <Icon className="mb-4 text-emerald-700" />
            <strong>{title}</strong>
            <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
          </Link>)}
      </div>
    </section>;
  }
  return <DashboardSummary organization={membership.organization.name} user={membership.userName}
    years={years.map(year => ({ ...year, startDate: year.startDate.toISOString().slice(0, 10), endDate: year.endDate.toISOString().slice(0, 10) }))}
    cashAccounts={cashAccounts} />;
}
