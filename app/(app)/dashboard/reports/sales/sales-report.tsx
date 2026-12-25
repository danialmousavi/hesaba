"use client";

import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Select } from "@/components/ui/primitives";
import { PersianDatePicker } from "@/components/ui/fields";
import { Metrics, money, ReportTable, useReport, YearField, type Year } from "../report-ui";

type Period = Year & {startDate:string;endDate:string};
type Report = {
  fiscalYear: Period; filters: { from:string; to:string; asOf:string };
  totals: { count:string; discount:string; tax:string; amount:string; paid:string; remaining:string };
  rows: {id:string; number:number; date:string; customerName:string; journalEntryId:string; amount:string; paid:string; remaining:string; paymentStatus:"unpaid"|"partial"|"paid"}[];
  page:number; pageSize:number;
};
const statuses = {all:"همه فاکتورها",unpaid:"دریافت‌نشده",partial:"دریافت جزئی",paid:"تسویه‌شده"};
const showDate = (date:string) => new Date(date).toLocaleDateString("fa-IR",{dateStyle:"medium",timeZone:"UTC"});
const defaults = (year:Period) => ({fiscalYearId:year.id,from:year.startDate,to:year.endDate,asOf:year.endDate,customerId:"",paymentStatus:"all"});

export function SalesReport({years,customers}:{years:Period[]; customers:{id:string;name:string;isActive:boolean}[]}) {
  const [expanded,setExpanded] = useState(false);
  const [values,setValues] = useState(defaults(years.find(y=>y.status==="OPEN") ?? years[0]));
  const [filters,setFilters] = useState(values);
  const [page,setPage] = useState(1);
  const [error,setError] = useState("");
  const year = years.find(y=>y.id===values.fiscalYearId)!;
  const query = new URLSearchParams({...filters,page:String(page),pageSize:"15"});
  if (!filters.customerId) query.delete("customerId");
  const {report,status,refresh} = useReport<Report>("/api/reports/sales?" + query);
  const totals = report?.totals;
  const rate = totals && BigInt(totals.amount)>0n ? Number(BigInt(totals.paid)*1000n/BigInt(totals.amount))/10 : null;
  const dirty = values !== filters;
  return <>
    <Button id="toggle-sales-filters" variant="outline" aria-expanded={expanded} aria-controls="sales-filters"
      className="w-full @[34rem]:hidden" onClick={()=>setExpanded(!expanded)}>
      <SlidersHorizontal size={16}/>{expanded ? "بستن فیلترها" : dirty ? "فیلترهای اعمال‌نشده" : "فیلتر گزارش"}
    </Button>
    <form id="sales-filters" className={"hs-panel min-w-0 items-end gap-4 text-sm @[34rem]:grid @[34rem]:grid-cols-2 @[48rem]:grid-cols-3 " + (expanded ? "grid" : "hidden")} onSubmit={e=>{
      e.preventDefault();
      const {from,to,asOf} = values;
      if (!from || !to || !asOf || from<year.startDate || to>year.endDate || from>to || asOf<to)
        return setError("بازه صدور باید داخل سال مالی باشد و تاریخ گزارش نباید پیش از پایان بازه باشد.");
      setError(""); setExpanded(false); setFilters(values); setPage(1); refresh();
    }}>
      <YearField years={years} value={year.id} change={id=>{
        setValues({...defaults(years.find(y=>y.id===id)!),customerId:values.customerId,paymentStatus:values.paymentStatus}); setError("");
      }}/>
      <label className="grid min-w-0 gap-2">مشتری<Select value={values.customerId} onChange={e=>setValues({...values,customerId:e.target.value})}>
        <option value="">همه مشتریان</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}{!c.isActive && " (غیرفعال)"}</option>)}
      </Select></label>
      <label className="grid min-w-0 gap-2">وضعیت دریافت<Select id="sales-status" value={values.paymentStatus} onChange={e=>setValues({...values,paymentStatus:e.target.value})}>
        {Object.entries(statuses).map(([v,label])=><option key={v} value={v}>{label}</option>)}
      </Select></label>
      {([["from","از تاریخ صدور"],["to","تا تاریخ صدور"],["asOf","محاسبه مانده تا تاریخ"]] as const).map(([key,title])=>
        <div key={key} className="grid min-w-0 gap-2">
          <label htmlFor={"sales-"+key}>{title}</label>
          <PersianDatePicker id={"sales-"+key} value={values[key]} min={year.startDate} max={key==="asOf"?undefined:year.endDate}
            onChange={date=>setValues({...values,[key]:date})}/>
        </div>)}
      <div className="col-span-full flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-xs leading-6 text-slate-600">دریافت و ابطال بر اساس تاریخ حسابداری محاسبه می‌شوند. تاریخ محاسبه مانده می‌تواند پس از پایان سال باشد.</p>
        <Button type="submit">نمایش گزارش</Button>
      </div>
      {(error || dirty) && <p role="status" className="col-span-full text-amber-900">{error || "برای اعمال تغییرات، نمایش گزارش را بزنید."}</p>}
    </form>
    {status}
    {report && totals && <>
      <div className="flex flex-wrap gap-2 text-xs text-slate-600">
        <span className="rounded-full bg-slate-100 px-3 py-1.5">{customers.find(c=>c.id===filters.customerId)?.name ?? "همه مشتریان"}</span>
        <span className="rounded-full bg-slate-100 px-3 py-1.5">{statuses[filters.paymentStatus as keyof typeof statuses]}</span>
        <span className="rounded-full bg-slate-100 px-3 py-1.5">تا {showDate(report.filters.asOf)}</span>
      </div>
      <Metrics first={["جمع فروش",totals.amount]} second={["دریافت‌شده",totals.paid]}
        highlight={["مانده دریافتنی",<>{money(totals.remaining)} ریال</>]}/>
      <section className="hs-panel space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-modam text-lg font-bold">نتیجه گزارش · {money(totals.count)} فاکتور</h2>
          <strong className="text-emerald-800">{rate===null ? "بدون فروش" : rate.toLocaleString("fa-IR")+"٪ وصول شده"}</strong>
        </div>
        <div aria-hidden className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{width:(rate ?? 0)+"%"}}/></div>
        <div className="flex flex-wrap justify-between gap-3 text-xs leading-6 text-slate-600">
          <span>{report.fiscalYear.name} · صدور از {showDate(report.filters.from)} تا {showDate(report.filters.to)} · مانده تا {showDate(report.filters.asOf)}</span>
          <span>جمع تخفیف {money(totals.discount)} · جمع مالیات {money(totals.tax)} ریال</span>
        </div>
        <p className="text-xs text-slate-500">مبالغ به ریال و جمع‌ها برای همه نتایج فیلترشده هستند.</p>
        <ReportTable rows={report.rows} title="فروش و مطالبات" empty="فاکتوری با این شرایط پیدا نشد." columns={[
          {title:"مشتری",cell:r=><>{r.customerName}<p className="text-xs text-slate-500">{showDate(r.date)}</p></>},
          {title:"سند حسابداری",cell:r=><Link className="font-semibold text-emerald-800 underline" href={"/dashboard/journal#journal-"+r.journalEntryId}>فاکتور شماره {r.number.toLocaleString("fa-IR")}</Link>},
          {title:"مبلغ",cell:r=>money(r.amount)},{title:"دریافت‌شده",cell:r=>money(r.paid)},{title:"مانده",cell:r=>money(r.remaining)},
          {title:"وضعیت",cell:r=><Badge tone={r.paymentStatus==="paid"?"success":r.paymentStatus==="partial"?"warning":"neutral"}>{statuses[r.paymentStatus]}</Badge>},
        ]}/>
        {BigInt(totals.count)>BigInt(report.pageSize) && <div className="flex items-center justify-between">
          <Button variant="outline" disabled={page<=1} onClick={()=>setPage(page-1)}>قبلی</Button>
          صفحه {page.toLocaleString("fa-IR")} از {money((BigInt(totals.count)+BigInt(report.pageSize)-1n)/BigInt(report.pageSize))}
          <Button variant="outline" disabled={BigInt(page*report.pageSize)>=BigInt(totals.count)} onClick={()=>setPage(page+1)}>بعدی</Button>
        </div>}
      </section>
    </>}
  </>;
}
