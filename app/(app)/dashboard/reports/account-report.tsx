"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, EmptyState, Select } from "@/components/ui/primitives";
import { CsvDownload } from "./csv-download";
import { Metrics, money, ReportTable, rial, useReport, YearField, type Year } from "./report-ui";

type Account = { id:string; name:string; code:string; isActive:boolean };
type Amounts = { debit:string; credit:string; debitBalance:string; creditBalance:string };
type Row = Amounts & {id:string} & (
  {code:string;name:string} | {description:string|null; entry:{number:number;date:string;description:string}}
);
type Report = {fiscalYear:{name:string}; account?:{name:string;code:string}; rows:Row[]; totals:Amounts};
const dateFormat = new Intl.DateTimeFormat("fa-IR",{dateStyle:"medium",timeZone:"UTC"});

export function AccountReport({ years,accounts }: { years:Year[]; accounts?:Account[] }) {
  const [year,setYear] = useState(years.find(y => y.status === "OPEN")?.id ?? years[0].id);
  const [account,setAccount] = useState("");
  const [before,setBefore] = useState(false);
  const route = accounts ? "general-ledger" : "trial-balance";
  const query = new URLSearchParams({fiscalYearId:year,...(accounts ? {accountId:account} : {beforeClosing:String(before)})});
  const {report,status,refresh} = useReport<Report>(accounts && !account ? "" : "/api/reports/" + route + "?" + query);
  const net = report ? BigInt(report.totals.debitBalance)-BigInt(report.totals.creditBalance) : 0n;
  const difference = report ? BigInt(report.totals.debit)-BigInt(report.totals.credit) : 0n;
  const title = report?.account ? report.account.code + " · " + report.account.name : before ? "تراز پیش از اختتامیه" : "تراز آزمایشی";
  return <>
    <form className="hs-panel grid items-end gap-3 @[40rem]:grid-cols-[1fr_1.5fr_auto]" onSubmit={e => {e.preventDefault();refresh();}}>
      <YearField years={years} value={year} change={setYear}/>
      {accounts ? <label className="grid min-w-0 gap-2 text-sm">حساب
        <Select id="ledger-account" required value={account} onChange={e => setAccount(e.target.value)}>
          <option value="">انتخاب حساب</option>
          {accounts.map(a => <option key={a.id} value={a.id}>{a.code} · {a.name}{!a.isActive && " (غیرفعال)"}</option>)}
        </Select>
      </label> : <label className="grid min-w-0 gap-2 text-sm">اسناد اختتامیه
        <Select id="closing-filter" value={String(before)} onChange={e => setBefore(e.target.value === "true")}>
          <option value="false">همه اسناد ثبت‌شده</option><option value="true">پیش از اختتامیه</option>
        </Select>
      </label>}
      <Button type="submit"><RefreshCw size={16}/>نمایش گزارش</Button>
    </form>
    {accounts && !account && <div className="hs-panel"><EmptyState title="حساب را انتخاب کنید" description="گردش اسناد و مانده پس از هر ردیف نمایش داده می‌شود."/></div>}
    {status}
    {report && <>
      <Metrics first={["گردش بدهکار",report.totals.debit]} second={["گردش بستانکار",report.totals.credit]}
        negative={!accounts && (difference !== 0n || net !== 0n)}
        highlight={accounts ? [net > 0n ? "مانده بدهکار" : net < 0n ? "مانده بستانکار" : "مانده پایان",rial(net < 0n ? -net : net)] :
          ["وضعیت تراز",difference === 0n && net === 0n ? "تراز است" : "عدم توازن"]}/>
      <section className="hs-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-modam text-lg font-bold wrap-anywhere">{title} · {report.fiscalYear.name}</h2>
          <CsvDownload key={query.toString()} url={"/api/reports/" + route + "/csv?" + query} filename={route+".csv"}/>
        </div>
        <p className="text-xs leading-6 text-slate-600">مبالغ به ریال هستند. گردش هر حساب مستقل از زیرحساب‌های آن است.</p>
        <ReportTable<Row> title={title} rows={report.rows} empty="برای این انتخاب گردش ثبت‌شده‌ای وجود ندارد." columns={[
          {title:accounts ? "سند و تاریخ" : "حساب",cell:r => "entry" in r ? <>سند {r.entry.number.toLocaleString("fa-IR")}<p className="text-xs text-slate-600">{dateFormat.format(new Date(r.entry.date))}</p></> : <><bdi>{r.code}</bdi> · {r.name}</>,total:accounts ? "جمع گردش و ماندهٔ پایان" : "جمع کل"},
          ...(accounts ? [{title:"شرح",cell:(r:Row) => "entry" in r ? r.description || r.entry.description : ""}] : []),
          {title:"گردش بدهکار",cell:r=>money(r.debit),total:money(report.totals.debit)},
          {title:"گردش بستانکار",cell:r=>money(r.credit),total:money(report.totals.credit)},
          {title:"مانده بدهکار",cell:r=>money(r.debitBalance),total:money(report.totals.debitBalance)},
          {title:"مانده بستانکار",cell:r=>money(r.creditBalance),total:money(report.totals.creditBalance)},
        ]}/>
      </section>
    </>}
  </>;
}
