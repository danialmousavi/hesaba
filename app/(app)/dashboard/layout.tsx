import Link from "next/link";
import { SignOutButton } from "./sign-out-button";
import { activeOrganizationTestEnabled } from "@/lib/active-organization";
import { OrganizationPicker } from "../organization-picker";
import { AssistantLauncher } from "../assistant-launcher";
import { readOrganizationPage } from "@/lib/organization-page";
import { connection } from "next/server";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const enabled = activeOrganizationTestEnabled();
  const organizationId = enabled ? (await readOrganizationPage(async () => null)).member.organizationId : undefined;
  return (
    <div data-active-organization-id={organizationId} className="min-h-screen bg-slate-50 text-slate-900" dir="rtl">
      <div className="flex min-h-screen w-full flex-col md:flex-row print:block print:min-h-0">
        <aside className="border-b border-slate-200 bg-white md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-b-0 md:border-l print:hidden">
          <div className="px-6 py-6">
            <Link href="/dashboard" className="font-modam text-2xl font-bold text-emerald-800">حسابا</Link>
            <p className="mt-1 text-xs text-slate-500">فضای کار حسابداری شما</p>
          </div>
          <nav aria-label="منوی اصلی" className="flex gap-2 overflow-x-auto px-4 pb-4 md:max-h-[calc(100vh-120px)] md:flex-col md:overflow-y-auto">
            <Link href="/dashboard" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">نمای کلی</Link>
            <Link href="/dashboard/organization" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">سازمان من</Link>
            <Link href="/dashboard/profile" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">پروفایل و امنیت</Link>
            <Link href="/dashboard/assistant" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">دستیار هوشمند</Link>
            <Link href="/dashboard/fiscal-years" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">سال مالی</Link>
            <Link href="/dashboard/accounts" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">کدینگ حساب‌ها</Link>
            <Link href="/dashboard/parties" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">مشتریان و تأمین‌کنندگان</Link>
            <Link href="/dashboard/products" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">کالا و خدمات</Link>
            <Link href="/dashboard/journal" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">اسناد حسابداری</Link>
            <Link href="/dashboard/transactions" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">درآمد و هزینه</Link>
            <Link href="/dashboard/invoices" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">فاکتورهای فروش</Link>
            <Link href="/dashboard/receipts" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">دریافت از مشتریان</Link>
            <Link href="/dashboard/supplier-payments" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">پرداخت به تأمین‌کنندگان</Link>
            <Link href="/dashboard/reports/trial-balance" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">تراز آزمایشی</Link>
            <Link href="/dashboard/reports/party-balances" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">مانده اشخاص و فاکتورها</Link>
            <Link href="/dashboard/reports/sales" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">گزارش فروش و مطالبات</Link>
            <Link href="/dashboard/reports/general-ledger" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">دفتر کل</Link>
            <Link href="/dashboard/reports/profit-loss" className="whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">سود و زیان</Link>
          </nav>
          <div className="hidden px-8 pt-5 text-xs leading-6 text-slate-400 md:block">بخش‌های حسابداری به‌تدریج به این منو اضافه می‌شوند.</div>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="flex min-h-20 items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-8 print:hidden">
            <div><p className="text-xs text-slate-500">فضای کاری</p><p className="mt-1 font-modam text-lg font-bold">حسابا</p>{enabled && <OrganizationPicker />}</div>
            <SignOutButton />
          </header>
          <main className="w-full px-5 py-8 sm:px-8 sm:py-10 print:p-0">{children}</main>
        </div>
      </div>
      <AssistantLauncher />
    </div>
  );
}
