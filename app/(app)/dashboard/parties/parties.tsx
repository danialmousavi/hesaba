"use client";

import { useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, Search, Sparkles, UserRoundPlus, X } from "lucide-react";
import { Button, Input, Select, Skeleton } from "@/components/ui/primitives";
import { useDirectoryEditor } from "../directory";
import { PartyFields, partyPayload, type Party } from "./party-controls";
import { PartyGroups, PartyRows, NoParties } from "./party-list";

export function Parties({ organization, canCreate, canManageAccounts }: {
  organization: string; canCreate: boolean; canManageAccounts: boolean;
}) {
  const [cards, setCards] = useState(false);
  const {
    current, counts, data, reload, search, setSearch, filters, setFilters, filtered,
    reset, show, panels, pagination,
  } = useDirectoryEditor<Party>({
    resource: "parties", organization, singular: "شخص", canWrite: canCreate,
    payload: partyPayload, fields: party => <PartyFields party={party} />,
  });
  const create = () => show({ kind: "edit" });
  return <section className="space-y-5">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="mb-1 truncate text-xs font-medium text-emerald-800">{organization}</p>
        <h1 className="font-modam text-xl font-bold sm:text-3xl">دفتر اشخاص</h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link href="/dashboard/assistant" aria-label="باز کردن دستیار هوشمند" title="دستیار هوشمند"
          className="hs-button border border-violet-200 bg-violet-50 px-3 text-violet-800 hover:bg-violet-100">
          <Sparkles size={18} /><span className="hidden sm:inline">دستیار هوشمند</span>
        </Link>
        {canCreate && <Button id="parties-create" className="px-3 shadow-sm sm:px-4" onClick={create}>
          <UserRoundPlus size={18} />شخص جدید
        </Button>}
      </div>
    </div>

    <PartyGroups selected={filters.choice} counts={counts}
      onSelect={choice => setFilters({ ...filters, choice, page: 1 })} />

    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-modam text-lg font-bold">
          فهرست اشخاص
          {data && <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-600">{data.total.toLocaleString("fa-IR")}</span>}
        </h2>
        <div className="ms-auto flex gap-1 rounded-xl bg-slate-100 p-1 md:order-last md:ms-0">
          {[List, LayoutGrid].map((Icon, index) => {
            const label = index ? "نمای کارتی" : "نمای فهرست";
            return <button key={label} type="button" title={label} aria-label={label} aria-pressed={cards === !!index}
              onClick={() => setCards(!!index)}
              className="cursor-pointer rounded-lg p-2 text-muted aria-pressed:bg-white aria-pressed:text-emerald-800 aria-pressed:shadow-sm">
              <Icon size={18} />
            </button>;
          })}
        </div>
        <div className="flex w-full flex-wrap gap-2 md:ms-auto md:w-auto md:flex-1 md:justify-end">
          <div className="relative min-w-36 flex-1 md:max-w-72">
            <Search size={17} className="absolute top-3.5 right-3 text-muted" />
            <Input id="parties-search" aria-label="جست‌وجو در اشخاص" className="bg-canvas px-9"
              value={search} onChange={event => setSearch(event.target.value)} maxLength={150} placeholder="نام، تلفن یا ایمیل" />
            {search && <button aria-label="پاک کردن جست‌وجو" className="absolute top-1 left-0 cursor-pointer p-2" onClick={() => setSearch("")}><X size={17} /></button>}
          </div>
          <Select aria-label="وضعیت" className="w-auto max-w-full bg-canvas text-xs sm:text-sm" value={filters.status}
            onChange={event => setFilters({ ...filters, status: event.target.value, page: 1 })}>
            <option value="all">همه وضعیت‌ها</option><option value="active">فعال</option><option value="inactive">غیرفعال</option>
          </Select>
        </div>
      </div>
      {filtered && <div className="flex items-center justify-between px-5 pb-3 text-xs text-slate-600">
        <span role="status">{data && data.total.toLocaleString("fa-IR") + " نتیجه"}</span>
        <button type="button" className="cursor-pointer font-semibold text-emerald-800" onClick={() => reset()}>پاک کردن فیلترها</button>
      </div>}
      {!current && <div role="status" className="space-y-3 p-5"><span className="sr-only">در حال دریافت فهرست…</span>
        {[1,2,3].map(key => <Skeleton className="h-16" key={key} />)}</div>}
      {current?.error && <div role="alert" className="p-5 text-sm text-red-700">{current.error}
        <Button variant="ghost" onClick={reload}>تلاش دوباره</Button></div>}
      {data && (data.rows.length ?
        <PartyRows rows={data.rows} cards={cards} canManage={canManageAccounts}
          edit={canCreate ? item => show({ kind: "edit", item }) : undefined}
          toggle={canCreate ? item => show({ kind: "status", item }) : undefined} /> :
        <NoParties filtered={filtered} create={canCreate ? create : undefined} />)}
      {data && (data.total > data.pageSize || data.page > 1) && <div className="border-t border-slate-100 p-4">{pagination}</div>}
    </section>
    {panels}
  </section>;
}
