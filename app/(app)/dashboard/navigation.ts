import {
  ArrowDownLeft, ArrowUpRight, BookOpen, BookOpenCheck, Building2,
  Calculator, CalendarDays, ChartNoAxesCombined, ChartPie, ContactRound,
  FileText, ShoppingCart, FolderTree, LayoutGrid, NotebookTabs, Package, Scale, Settings,
  ShieldUser, Sparkles, UsersRound, Wallet, type LucideIcon,
} from "lucide-react";

type Destination = { title: string; href: string; icon: LucideIcon };
type Section = { title: string; icon?: LucideIcon; links: Destination[] };

export const sections: Section[] = [
  { title: "خانه", links: [
    { title: "داشبورد", href: "/dashboard", icon: LayoutGrid },
    { title: "دستیار هوشمند", href: "/dashboard/assistant", icon: Sparkles },
  ] },
  { title: "عملیات روزانه", links: [
    { title: "فاکتورهای فروش", href: "/dashboard/invoices", icon: FileText },
    { title: "فاکتورهای خرید", href: "/dashboard/purchase-invoices", icon: ShoppingCart },
    { title: "درآمد و هزینه", href: "/dashboard/transactions", icon: Wallet },
    { title: "دریافت از مشتریان", href: "/dashboard/receipts", icon: ArrowDownLeft },
    { title: "پرداخت به تأمین‌کنندگان", href: "/dashboard/supplier-payments", icon: ArrowUpRight },
  ] },
  { title: "اطلاعات پایه", links: [
    { title: "اشخاص", href: "/dashboard/parties", icon: UsersRound },
    { title: "کالا و خدمات", href: "/dashboard/products", icon: Package },
  ] },
  { title: "گزارش‌ها", icon: ChartPie, links: [
    { title: "فروش و مطالبات", href: "/dashboard/reports/sales", icon: ChartNoAxesCombined },
    { title: "مانده اشخاص و فاکتورها", href: "/dashboard/reports/party-balances", icon: ContactRound },
    { title: "سود و زیان", href: "/dashboard/reports/profit-loss", icon: BookOpenCheck },
    { title: "تراز آزمایشی", href: "/dashboard/reports/trial-balance", icon: Scale },
    { title: "دفتر کل", href: "/dashboard/reports/general-ledger", icon: BookOpen },
  ] },
  { title: "حسابداری", icon: Calculator, links: [
    { title: "اسناد حسابداری", href: "/dashboard/journal", icon: NotebookTabs },
    { title: "کدینگ حساب‌ها", href: "/dashboard/accounts", icon: FolderTree },
    { title: "سال مالی", href: "/dashboard/fiscal-years", icon: CalendarDays },
  ] },
  { title: "تنظیمات", icon: Settings, links: [
    { title: "سازمان من", href: "/dashboard/organization", icon: Building2 },
    { title: "پروفایل و امنیت", href: "/dashboard/profile", icon: ShieldUser },
  ] },
];

export function currentDestination(path: string) {
  for (const section of sections) {
    const link = section.links.find(({ href }) =>
      path === href || (href !== "/dashboard" && path.startsWith(href + "/"))
    );
    if (link) return { section, link };
  }
}
