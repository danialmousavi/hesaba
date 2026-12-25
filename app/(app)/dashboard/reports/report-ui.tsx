import { useEffect, useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Scale } from "lucide-react";
import { Button, EmptyState, Select, Skeleton, StatCard } from "@/components/ui/primitives";
import { organizationFetch } from "@/lib/organization-fetch";

export type Year = { id:string; name:string; status:"OPEN" | "CLOSED" };
export const money = (value:string | bigint) => BigInt(value).toLocaleString("fa-IR");
export const rial = (value:string | bigint) => <><bdi>{money(value)}</bdi> <small className="text-xs font-medium">ریال</small></>;
export function useReport<T>(url:string) {
  const [revision,setRevision] = useState(0);
  const [result,setResult] = useState<{key:string; data?:T; error?:string}>();
  const key = url + ":" + revision;
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await organizationFetch(url,{cache:"no-store",signal:controller.signal});
        const data = await response.json();
        if (!response.ok) throw Error(data.error || "دریافت گزارش انجام نشد.");
        if (!controller.signal.aborted) setResult({key,data});
      } catch (e) {
        if (!controller.signal.aborted) setResult({key,error:e instanceof Error ? e.message : "اتصال به سرور برقرار نشد."});
      }
    }
    void load();
    return () => controller.abort();
  },[url,key]);
  const current = result?.key === key ? result : null;
  const refresh = () => setRevision(n => n+1);
  const status = !url ? null : !current ? <div role="status" aria-label="در حال دریافت گزارش" className="space-y-4"><Skeleton className="h-24"/><Skeleton className="h-52"/></div> :
    current.error ? <div role="alert" className="hs-panel flex flex-wrap items-center justify-between gap-3 text-red-800">{current.error}<Button variant="outline" onClick={refresh}>تلاش دوباره</Button></div> : null;
  return {report:current?.data,status,refresh};
}

export function YearField({years,value,change}:{years:Year[];value:string;change:(id:string)=>void}) {
  return <label className="grid min-w-0 gap-2 text-sm font-medium">سال مالی
    <Select value={value} onChange={event => change(event.target.value)}>
      {years.map(y => <option value={y.id} key={y.id}>{y.name} · {y.status === "OPEN" ? "باز" : "بسته"}</option>)}
    </Select>
  </label>;
}

export function Metrics({first,second,highlight,negative=false}: {
  first:[string,string]; second:[string,string]; highlight:[string,ReactNode]; negative?:boolean;
}) {
  return <div data-report-metrics className="grid gap-3 @[34rem]:grid-cols-2 @[48rem]:grid-cols-3">
    <StatCard title={first[0]} value={rial(first[1])} icon={<ArrowDownLeft size={17}/>} tone="success"/>
    <StatCard title={second[0]} value={rial(second[1])} icon={<ArrowUpRight size={17}/>} tone="neutral"/>
    <div className={"rounded-2xl p-4 text-white sm:p-5 @[34rem]:col-span-2 @[48rem]:col-span-1 " + (negative ? "bg-rose-900" : "bg-teal-950")}>
      <div className="flex items-center justify-between gap-2 text-sm">{highlight[0]}<span className="rounded-xl bg-white/10 p-2"><Scale size={17}/></span></div>
      <p className="mt-3 text-xl font-bold wrap-anywhere">{highlight[1]}</p>
    </div>
  </div>;
}

export function ReportTable<T extends {id:string}>({title,columns,rows,empty}:{
  title:string; rows:T[]; empty:string;
  columns:{title:string; cell:(row:T)=>ReactNode; total?:ReactNode}[];
}) {
  if (!rows.length) return <EmptyState title={empty}/>;
  const totals = columns.some(c => c.total !== undefined);
  return <div className="@container">
    <table className="hidden w-full table-fixed text-start text-sm leading-6 wrap-anywhere @[49rem]:table">
      <caption className="sr-only">{title} به ریال</caption>
      <thead><tr className="bg-slate-100 text-slate-600">{columns.map(c => <th key={c.title} scope="col" className="p-3 text-start">{c.title}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.id} className="border-b border-slate-100 hover:bg-teal-50/50">
        {columns.map(c => <td className="p-3 first:font-semibold" key={c.title}>{c.cell(row)}</td>)}
      </tr>)}</tbody>
      {totals && <tfoot><tr className="bg-teal-50 font-bold text-teal-950">{columns.map(c => <td key={c.title} className="p-3">{c.total}</td>)}</tr></tfoot>}
    </table>
    <div className="space-y-3 @[49rem]:hidden">
      {[...rows,...(totals ? [null] : [])].map(row => <dl key={row?.id ?? "total"}
        className={"grid grid-cols-2 gap-3 rounded-xl border p-3 text-sm wrap-anywhere " + (row ? "border-slate-200" : "border-teal-100 bg-teal-50")}>
        {columns.map(c => !row && c.total === undefined ? null : <div key={c.title} className="first:col-span-full first:border-b first:border-slate-200 first:pb-2">
          <dt className="mb-1 text-xs text-slate-600">{c.title}</dt><dd className="font-semibold">{row ? c.cell(row) : c.total}</dd>
        </div>)}
      </dl>)}
    </div>
  </div>;
}
