"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { CsvDownload } from "../csv-download";
import { Metrics, money, ReportTable, rial, useReport, YearField, type Year } from "../report-ui";

type Report = { fiscalYear: { name: string }; rows: { id: string; code: string; name: string; type: "REVENUE" | "EXPENSE"; net: string }[]; totals: { revenue: string; expenses: string; profit: string } };

export function ProfitLoss({ years }: { years: Year[] }) {
  const [year,setYear] = useState(years.find(y => y.status === "OPEN")?.id ?? years[0].id);
  const query = new URLSearchParams({fiscalYearId:year});
  const {report,status,refresh} = useReport<Report>("/api/reports/profit-loss?" + query);
  const profit = BigInt(report?.totals.profit ?? "0");
  const scale = report?.rows.reduce((max,row) => {
    const n = BigInt(row.net);
    return n > max ? n : -n > max ? -n : max;
  },1n) ?? 1n;
  return <>
    <form className="hs-panel flex flex-wrap items-end gap-3 [&_label]:grow" onSubmit={e=>{e.preventDefault();refresh();}}>
      <YearField years={years} value={year} change={setYear}/>
      <Button type="submit"><RefreshCw size={16}/>نمایش گزارش</Button>
    </form>
    {status}
    {report && <>
      <Metrics first={["خالص درآمد",report.totals.revenue]} second={["خالص هزینه",report.totals.expenses]}
        highlight={[profit < 0n ? "زیان" : profit > 0n ? "سود" : "سود و زیان",rial(profit < 0n ? -profit : profit)]} negative={profit<0n}/>
      <section className="hs-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-modam text-lg font-bold">عملکرد {report.fiscalYear.name}</h2>
          <CsvDownload key={year} url={"/api/reports/profit-loss/csv?"+query} filename="profit-loss.csv"/>
        </div>
        <p className="text-xs leading-6 text-slate-600">مبالغ به ریال و برای گردش مستقیم هر حساب هستند. طول نوارها بزرگی مانده را نسبت به بزرگ‌ترین مانده نشان می‌دهد.</p>
        <ReportTable title="جزئیات حساب‌ها" rows={report.rows} empty="برای این سال مالی درآمد یا هزینه‌ای ثبت نشده است." columns={[
          {title:"حساب",cell:r=><><bdi>{r.code}</bdi> · {r.name}</>},
          {title:"نوع",cell:r=>r.type === "REVENUE" ? "درآمد" : "هزینه"},
          {title:"ماندهٔ خالص",cell:r=><div><bdi>{money(r.net)}</bdi>
            <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className={"h-full rounded-full " + (r.type === "REVENUE" ? "bg-emerald-600" : "bg-rose-500")}
                style={{width:Math.abs(Number(BigInt(r.net)*1000n/scale))/10+"%"}}/>
            </div></div>},
        ]}/>
      </section>
    </>}
  </>;
}
