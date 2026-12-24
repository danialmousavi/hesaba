"use client";

import { useState } from "react";
import { Banknote, CircleHelp, Ellipsis, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, DataTable, EmptyState, Input, Select, Skeleton, StatCard } from "@/components/ui/primitives";
import { MoneyInput, PersianDatePicker } from "@/components/ui/fields";
import { ConfirmDialog, Drawer, Dropdown, Modal, SearchableSelect, Tooltip } from "@/components/ui/overlays";
import { displayMoney } from "@/components/ui/money";

const accounts = [{ value: "cash", label: "صندوق فروشگاه" }, { value: "bank", label: "بانک ملت" }];
const rows = [
  { id: "۱", title: "خدمات طراحی", amount: "25000000", paid: true },
  { id: "۲", title: "پشتیبانی ماهانه", amount: "7000000", paid: false },
];

export function Showcase() {
  const [amount, setAmount] = useState("25000000");
  const [date, setDate] = useState("2026-04-04");
  const [account, setAccount] = useState("cash");
  const preview = <span> {displayMoney(amount) || "۰"} ریال</span>;
  return <main className="min-h-screen bg-canvas px-4 py-8 text-ink">
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="font-bold text-emerald-700">حسابا</p>
          <h1 className="mt-1 font-modam text-3xl font-bold">کتابخانه رابط کاربری</h1></div>
        <Badge tone="warning">داده‌های نمایشی</Badge>
      </header>
      <section className="grid gap-4 md:grid-cols-3">
        <StatCard title="مبلغ واردشده" value={preview} icon={<Banknote />} tone="success" detail="واحد نمایش ریال است" />
        <div className="hs-panel space-y-4"><Badge tone="ai">دستیار هوشمند</Badge>
          <Drawer title="دستیار حسابا" description="نمونه پنل کناری" trigger={<Button variant="ai" className="w-full"><Sparkles size={18} />نمایش دستیار</Button>}>{preview}</Drawer>
        </div>
        <div className="hs-panel space-y-4" aria-label="نمونه بارگذاری"><Skeleton className="h-4 w-24" /><Skeleton className="h-8 w-40" /><Skeleton /></div>
      </section>
      <section className="hs-panel space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-modam text-xl font-bold">ثبت آزمایشی</h2>
          <Tooltip text="این صفحه اطلاعاتی ذخیره نمی‌کند"><Button variant="ghost" aria-label="راهنما"><CircleHelp size={18} /></Button></Tooltip>
        </div>
        <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-2">شرح<Input placeholder="مثلاً خدمات طراحی" /></label>
          <label className="space-y-2">نوع عملیات<Select><option>درآمد</option><option>هزینه</option></Select></label>
          <div className="space-y-2"><label htmlFor="sample-amount">مبلغ به ریال</label>
            <MoneyInput id="sample-amount" value={amount} onChange={setAmount} unit="ریال" /></div>
          <div className="space-y-2"><label htmlFor="sample-date">تاریخ</label>
            <PersianDatePicker id="sample-date" value={date} onChange={setDate} /></div>
          <div className="space-y-2"><p>حساب</p>
            <SearchableSelect label="انتخاب حساب" options={accounts} value={account} onChange={setAccount} /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ConfirmDialog title="تأیید آزمایشی" description="این عملیات فقط پیام موفقیت نمایش می‌دهد."
            trigger={<Button>تأیید نمونه</Button>} onConfirm={() => toast.success("آزمایش با موفقیت انجام شد.")} />
          <Modal title="پیش‌نمایش" description="مبلغ فرم نمونه" trigger={<Button variant="outline">پیش‌نمایش</Button>}>{preview}</Modal>
          <Button loading variant="outline">در حال پردازش</Button>
          <Dropdown trigger={<Button variant="ghost" aria-label="گزینه‌ها"><Ellipsis /></Button>}
            items={[{ label: "پاک کردن مبلغ", onSelect: () => setAmount("") }]} />
        </div>
      </section>
      <DataTable caption="فاکتورهای نمونه" rows={rows} rowKey={row => row.id} columns={[
        { key: "title", label: "شرح", render: row => row.title },
        { key: "amount", label: "مبلغ (ریال)", render: row => displayMoney(row.amount) },
        { key: "status", label: "وضعیت", render: row => <Badge tone={row.paid ? "success" : "warning"}>{row.paid ? "پرداخت شده" : "در انتظار"}</Badge> },
      ]} />
      <EmptyState title="هنوز سندی ثبت نشده است" description="نمونه وضعیت خالی فهرست" />
    </div>
  </main>;
}
