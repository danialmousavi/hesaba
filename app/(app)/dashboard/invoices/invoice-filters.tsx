import { Select } from "@/components/ui/primitives";
import type { Year } from "./types";

export type InvoiceStatus = "draft" | "issued" | "cancelled";

export function InvoiceFilters({ years, year, status, pending, purchase, onChange }: {
  years: Year[]; year: string; status: InvoiceStatus; pending: boolean; purchase?: boolean;
  onChange: (status: InvoiceStatus, year: string) => void;
}) {
  const tabs: [InvoiceStatus,string][] = [["draft","پیش‌نویس"],["issued",purchase ? "ثبت‌شده" : "صادرشده"]];
  if (!purchase) tabs.push(["cancelled","باطل‌شده"]);
  return <div className={"flex flex-wrap items-center justify-between gap-3 " + (purchase ? "border-b border-slate-100 pb-4" : "")}>
    <div role="group" aria-label="وضعیت فاکتور" className="flex w-full rounded-xl bg-slate-100 p-1 sm:w-auto">
      {tabs.map(([value,label]) => <button key={value} data-status={value} type="button" disabled={pending} aria-pressed={status === value}
        onClick={() => onChange(value, year)}
        className="min-h-10 flex-1 whitespace-nowrap rounded-lg px-1 text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-emerald-800 aria-pressed:shadow-sm sm:px-5 sm:text-sm">{label}</button>)}
    </div>
    <div className="w-full sm:w-56"><Select aria-label="سال مالی" disabled={pending} value={year} onChange={e => onChange(status,e.target.value)}>
      <option value="">همه سال‌های مالی</option>
      {years.map(y => <option key={y.id} value={y.id}>{y.name} · {y.status === "OPEN" ? "باز" : "بسته"}</option>)}
    </Select></div>
  </div>;
}
