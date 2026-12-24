import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, BookOpen, PencilLine, Stamp, Trash2 } from "lucide-react";
import { Badge, Button } from "@/components/ui/primitives";
import { labels, methods, type Draft, type Posted } from "./types";

const dateFormat = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "UTC" });
export const rial = (amount: string | bigint) => BigInt(amount).toLocaleString("fa-IR") + " ریال";
export const accountName = (account: Draft["categoryAccount"]) => <><bdi>{account.code}</bdi> · {account.name}</>;

export function TransactionSummary({ item }: { item: Draft | Posted }) {
  const income = item.type === "INCOME";
  const Icon = income ? ArrowDownLeft : ArrowUpRight;
  return <>
    <div className="flex items-start gap-3">
      <span className={"grid size-11 shrink-0 place-items-center rounded-2xl " + (income ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800")}>
        <Icon size={23}/>
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-modam text-lg font-bold wrap-anywhere">{item.description}</h3>
        <p className="mt-1 text-xs leading-6 wrap-anywhere text-slate-600">{dateFormat.format(new Date(item.date))} · {item.fiscalYear.name} · {methods[item.paymentMethod]}</p>
      </div>
      {item.status === "DRAFT" ? <Badge tone="warning">پیش‌نویس</Badge> : <Badge tone="success">ثبت‌شده</Badge>}
    </div>
    <div className={"flex flex-wrap items-baseline justify-between gap-2 rounded-xl p-3 " + (income ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900")}>
      <span className="text-sm font-semibold">{labels[item.type]}</span>
      <strong className="text-xl wrap-anywhere">{rial(item.amount)}</strong>
    </div>
  </>;
}

type Props = {
  item: Draft | Posted; canWrite: boolean;
  onAction: (item: Draft, action: "edit" | "delete" | "post") => void;
};

export function TransactionCard({ item, canWrite, onAction }: Props) {
  return <li className="hs-panel min-w-0 space-y-4" data-transaction-id={item.id}>
    <TransactionSummary item={item}/>
    <dl className="grid grid-cols-2 gap-3 text-sm wrap-anywhere">
      <div><dt className="mb-1 text-xs text-slate-500">حساب {labels[item.type]}</dt><dd>{accountName(item.categoryAccount)}</dd></div>
      <div><dt className="mb-1 text-xs text-slate-500">حساب تسویه</dt><dd>{accountName(item.settlementAccount)}</dd></div>
    </dl>
    {item.status === "POSTED" ? item.journalEntry ?
      <Link href={"/dashboard/journal#journal-" + item.journalEntry.id} className="hs-button w-full border border-emerald-200 text-emerald-800 hover:bg-emerald-50">
        <BookOpen size={16}/>مشاهده سند شماره {item.journalEntry.number.toLocaleString("fa-IR")}
      </Link> : <p className="text-sm text-red-700">سند مرتبط در دسترس نیست.</p> :
      canWrite && item.fiscalYear.status === "OPEN" && <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <Button className="order-last grow px-2" onClick={() => onAction(item,"post")}><Stamp size={16}/>پیش‌نمایش و ثبت نهایی</Button>
        <Button variant="outline" aria-label="ویرایش پیش‌نویس" title="ویرایش پیش‌نویس" className="px-3" onClick={() => onAction(item,"edit")}><PencilLine size={17}/></Button>
        <Button variant="ghost" aria-label="حذف پیش‌نویس" title="حذف پیش‌نویس" className="px-3 text-rose-700" onClick={() => onAction(item,"delete")}><Trash2 size={17}/></Button>
      </div>}
  </li>;
}
