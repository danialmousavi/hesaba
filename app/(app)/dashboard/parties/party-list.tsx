import {
  BookUser, Boxes, CircleCheck, ContactRound, Mail, MapPin, Pencil, Phone, Power,
  SearchX, ShoppingBag, UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { PartyAccounts } from "./party-accounts";
import type { Party } from "./party-controls";

const groups = [
  { key: "all", label: "همه اشخاص", icon: UsersRound, color: "bg-sky-50 text-sky-700" },
  { key: "customer", label: "مشتریان", icon: ShoppingBag, color: "bg-emerald-50 text-emerald-700" },
  { key: "supplier", label: "تأمین‌کنندگان", icon: Boxes, color: "bg-violet-50 text-violet-700" },
];

export function PartyGroups({ selected, counts, onSelect }: {
  selected: string; counts?: Record<string, number>; onSelect: (role: string) => void;
}) {
  return <div role="group" aria-label="فیلتر بر اساس نقش" className="grid grid-cols-3 gap-2 sm:gap-4">
    {groups.map(({ key, label, icon: Icon, color }) => {
      const active = selected === key;
      return <button key={key} type="button" aria-pressed={active} onClick={() => onSelect(key)}
        className={`relative isolate flex min-w-0 cursor-pointer flex-col items-center gap-2 overflow-hidden rounded-2xl border px-1 py-3 shadow-sm motion-safe:transition sm:flex-row sm:gap-4 sm:p-5 sm:text-start ${active
          ? "border-emerald-900 bg-linear-to-bl from-[#113d3d] to-[#08755d] text-white"
          : "border-slate-200 bg-white text-ink hover:border-emerald-400"}`}>
        {active && <svg aria-hidden className="absolute inset-y-0 left-0 -z-10 h-full text-emerald-200/20" viewBox="0 0 170 110" fill="none">
          {[32, 45, 59, 74, 90, 107, 125].map(r => <circle key={r} cx="8" cy="111" r={r} stroke="currentColor" />)}
        </svg>}
        <span className={`grid size-8 shrink-0 place-items-center rounded-xl sm:size-12 sm:rounded-2xl ${active ? "bg-emerald-200/15 text-emerald-200" : color}`}>
          <Icon className="size-4 sm:size-6" />
        </span>
        <span className="flex flex-col gap-1">
          <span className={`text-[11px] font-medium sm:text-sm ${active ? "text-emerald-50" : "text-slate-600"}`}>{label}</span>
          <strong className="text-xl tabular-nums sm:text-2xl">{counts?.[key]?.toLocaleString("fa-IR") ?? "—"}</strong>
        </span>
        {active && <CircleCheck size={18} className="ms-auto hidden self-start text-emerald-200 md:block" />}
      </button>;
    })}
  </div>;
}

const colors = [
  "bg-teal-100 text-teal-800", "bg-violet-100 text-violet-800", "bg-sky-100 text-sky-800",
  "bg-orange-100 text-orange-800", "bg-rose-100 text-rose-800",
];

function Identity({ party }: { party: Party }) {
  const words = party.name.trim().split(/\s+/);
  const initials = words.slice(0, 2).map(word => Array.from(word)[0]).join(" ");
  const color = colors[Array.from(party.name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length];
  return <div className="flex min-w-0 items-center gap-3">
    <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-2xl text-sm font-bold ${color}`}>{initials}</span>
    <div className="min-w-0 text-start">
      <strong className="block leading-6 wrap-anywhere">{party.name}</strong>
      {party.address && <details className="mt-1 text-xs leading-5 text-slate-600">
        <summary className="flex cursor-pointer items-center gap-1 text-slate-500 hover:text-emerald-800">
          <MapPin size={13} />نمایش نشانی
        </summary>
        <p className="mt-1 wrap-anywhere">{party.address}</p>
      </details>}
    </div>
  </div>;
}

function Roles({ party }: { party: Party }) {
  return <div className="flex flex-wrap gap-1.5 text-xs font-medium">
    {party.isCustomer && <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-emerald-800">
      <ShoppingBag size={13} />مشتری</span>}
    {party.isSupplier && <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 px-2.5 py-1.5 text-violet-800">
      <Boxes size={14} />تأمین‌کننده</span>}
  </div>;
}

function Contact({ party }: { party: Party }) {
  return <div className="min-w-0 space-y-1.5 text-start text-sm">
    {party.phone && <a className="flex items-center gap-2 text-slate-700 hover:text-emerald-700" href={"tel:" + party.phone}>
      <Phone size={14} className="shrink-0 text-muted" /><bdi dir="ltr" className="wrap-anywhere">{party.phone}</bdi>
    </a>}
    {party.email && <a className="flex items-center gap-2 text-xs text-slate-600 hover:text-emerald-700" href={"mailto:" + party.email}>
      <Mail size={14} className="shrink-0 text-muted" /><bdi dir="ltr" className="wrap-anywhere">{party.email}</bdi>
    </a>}
    {!party.phone && !party.email && <span className="text-xs text-muted">اطلاعات تماس ثبت نشده</span>}
  </div>;
}

function Status({ active }: { active: boolean }) {
  return <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs text-slate-600">
    <span className={`size-2 rounded-full ring-4 ${active ? "bg-emerald-500 ring-emerald-50" : "bg-slate-400 ring-slate-100"}`} />
    {active ? "فعال" : "غیرفعال"}
  </span>;
}

type ListProps = {
  rows: Party[]; cards: boolean; canManage: boolean;
  edit?: (item: Party) => void; toggle?: (item: Party) => void;
};

export function PartyRows({ rows, cards, canManage, edit, toggle }: ListProps) {
  function actions(party: Party) {
    const status = party.isActive ? "غیرفعال کردن" : "فعال کردن";
    return <div className="flex items-center justify-end">
      <PartyAccounts party={party} canManage={canManage} />
      {edit && <Button variant="ghost" className="px-3" title="ویرایش" aria-label={"ویرایش " + party.name} onClick={() => edit(party)}><Pencil size={17} /></Button>}
      {toggle && <Button variant="ghost" className={`px-3 ${party.isActive ? "text-slate-500 hover:text-rose-700" : "text-emerald-700"}`}
        aria-label={status + " " + party.name} title={status} onClick={() => toggle(party)}><Power size={17} /></Button>}
    </div>;
  }
  if (cards) return <ul className="grid gap-4 px-4 pb-5 sm:grid-cols-2 sm:px-5 xl:grid-cols-3">
    {rows.map(party => <li key={party.id} className="flex min-w-0 flex-col gap-4 rounded-2xl border border-slate-200 bg-linear-to-b from-slate-50 to-white p-4 pb-2 text-sm hover:border-emerald-300">
      <Identity party={party} />
      <Roles party={party} />
      <Contact party={party} />
      <div className="mt-auto flex items-center justify-between border-t border-slate-200 pt-1">
        <Status active={party.isActive} />{actions(party)}
      </div>
    </li>)}
  </ul>;
  return <table className="block w-full text-sm lg:table lg:table-fixed">
    <caption className="sr-only">مشتریان و تأمین‌کنندگان</caption>
    <thead className="hidden border-y border-slate-100 bg-slate-50/90 text-xs text-slate-600 lg:table-header-group">
      <tr className="[&>th]:py-3 [&>th]:font-medium">
        <th scope="col" className="ps-5 text-start">نام شخص</th>
        <th scope="col" className="w-[30%] text-start">اطلاعات تماس</th>
        <th scope="col" className="w-[21%] text-start">نقش</th>
        <th scope="col" className="w-20 text-start">وضعیت</th>
        <th scope="col" className="w-36 pe-6 text-end">عملیات</th>
      </tr>
    </thead>
    <tbody className="block divide-y divide-slate-100 lg:table-row-group">
      {rows.map(party => <tr key={party.id} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-4 hover:bg-emerald-50/30 lg:table-row">
        <td className="min-w-0 lg:py-4 lg:ps-5 lg:pe-3"><Identity party={party} /></td>
        <td className="col-span-2 min-w-0 lg:pe-3"><Contact party={party} /></td>
        <td className="lg:pe-2"><Roles party={party} /></td>
        <td className="col-start-2 row-start-1 justify-self-end"><Status active={party.isActive} /></td>
        <td className="lg:pe-3">{actions(party)}</td>
      </tr>)}
    </tbody>
  </table>;
}

export function NoParties({ filtered, create }: { filtered: boolean; create?: () => void }) {
  const Icon = filtered ? SearchX : BookUser;
  return <div className="flex flex-col items-center gap-3 border-t border-slate-100 px-5 py-12 text-center">
    <div aria-hidden className="relative my-2">
      <ContactRound className="absolute top-0 right-8 size-16 rotate-12 rounded-2xl border border-violet-100 bg-violet-50 p-4 text-violet-400" />
      <span className="relative grid size-16 -rotate-6 place-items-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm"><Icon size={28} /></span>
    </div>
    <h3 className="font-modam text-xl font-bold">{filtered ? "نتیجه‌ای پیدا نشد" : "دفتر اشخاص هنوز خالی است"}</h3>
    <p className="text-sm leading-7 text-slate-600">{filtered ? "عبارت جست‌وجو یا فیلترها را تغییر دهید." : "مشتریان و تأمین‌کنندگان این سازمان اینجا نمایش داده می‌شوند."}</p>
    {!filtered && create && <Button onClick={create} variant="outline">ثبت اولین شخص</Button>}
  </div>;
}
