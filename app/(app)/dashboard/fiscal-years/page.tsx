import { readOrganizationPage } from "@/lib/organization-page";
import { FiscalYearForm } from "./year-form";
import { CalendarDays, LockKeyhole } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { ClosingPanel, ClosingResult } from "./closing-panel";

export const instant = false;

export default async function FiscalYearsPage() {
  const { member, data: [years, equityAccounts] } = await readOrganizationPage((tx, member) => Promise.all([
    tx.fiscalYear.findMany({ where: { organizationId: member.organizationId }, orderBy: { startDate: "desc" }, include: { closingSource: { select: { id: true, summary: true, targetYear: { select: { id: true, name: true } }, temporaryEntry: { select: { id: true, number: true } }, permanentEntry: { select: { id: true, number: true } }, openingEntry: { select: { id: true, number: true } } } } } }),
    member.role === "ADMIN" ? tx.ledgerAccount.findMany({ where: { organizationId: member.organizationId, type: "EQUITY", isActive: true, children: { none: {} }, partyLinks: { none: {} } }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }) : Promise.resolve([]),
  ]));
  const open = years.find(year => year.status === "OPEN");
  const admin = member.role === "ADMIN";
  const format = (date: Date) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "UTC" }).format(date);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran" }).format(new Date());
  const day = 86_400_000;
  const next = years.length ? new Date(years[0].endDate.getTime() + day).toISOString().slice(0,10) : null;

  return <section className="space-y-5 text-sm">
    <header className="flex items-center justify-between">
      <div>
        <p className="text-slate-500">حسابداری · {member.organization.name}</p>
        <h1 className="my-2 text-2xl font-bold">سال‌های مالی</h1>
        <p className="text-slate-600">برای ثبت عملیات مالی، تاریخ سند باید در محدودهٔ سال باز باشد.</p>
      </div>
      <Badge>{admin ? years.length.toLocaleString("fa-IR") + " سال مالی" : "فقط مشاهده"}</Badge>
    </header>
    {!open && (admin ? <FiscalYearForm today={today} next={next} /> :
      <p className="hs-panel p-5">سال مالی بازی وجود ندارد. ایجاد سال مالی در اختیار مدیر سازمان است.</p>)}
    {years.some(y => y.status === "CLOSED") && !open && <h2 className="font-bold">سال‌های بسته</h2>}
    {[...(open ? [open] : []), ...years.filter(y => y.status === "CLOSED")].map((year,index) => {
      const active = year.status === "OPEN";
      const days = (year.endDate.getTime()-year.startDate.getTime()) / day + 1;
      const elapsed = Math.max(0, Math.min(days, (Date.parse(today)-year.startDate.getTime()) / day + 1));
      const percent = elapsed === days ? 100 : Math.floor(100 * elapsed / days);
      const closing = year.closingSource;
      const summary = closing?.summary && typeof closing.summary === "object" && !Array.isArray(closing.summary) ? closing.summary : null;
      const result = typeof summary?.result === "string" && /^-?\d+$/.test(summary.result) ? summary.result : null;
      const Icon = active ? CalendarDays : LockKeyhole;
      return <div key={year.id} className="space-y-4">
        {open && index === 1 && <h2 className="font-bold">سال‌های بسته</h2>}
        <article className={"hs-panel space-y-5 p-6 " + (active ? "ring-1 ring-emerald-200" : "")}>
          <div className="flex items-center justify-between gap-5">
            <div className="flex items-center gap-3">
              <Icon className={"size-12 shrink-0 rounded-xl p-3 " + (active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")} />
              <h3 className="break-all text-lg font-bold">{year.name}</h3>
              <Badge tone={active ? "success" : "neutral"}>{active ? "باز" : "بسته"}</Badge>
            </div>
            <dl className="flex shrink-0 gap-10">
              <div><dt className="mb-1 text-xs text-slate-500">شروع سال</dt><dd>{format(year.startDate)}</dd></div>
              <div><dt className="mb-1 text-xs text-slate-500">پایان سال</dt><dd>{format(year.endDate)}</dd></div>
            </dl>
          </div>
          {active && <div className="space-y-3 rounded-xl bg-slate-50 p-4">
            <div className="flex justify-between">
              <strong>پیشرفت زمانی سال · {percent.toLocaleString("fa-IR")}٪</strong>
              <span className="text-slate-600">{!elapsed ? "هنوز شروع نشده" : elapsed === days && Date.parse(today) > year.endDate.getTime() ? "بازهٔ زمانی پایان یافته و سال هنوز باز است" : "روز " + elapsed.toLocaleString("fa-IR") + " از " + days.toLocaleString("fa-IR")}</span>
            </div>
            <progress aria-label="پیشرفت زمانی سال مالی" className="block h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-slate-200 [&::-webkit-progress-value]:bg-emerald-600" value={elapsed} max={days} />
          </div>}
          {closing && result !== null && <ClosingResult closing={{ id: closing.id, targetYear: closing.targetYear, result, entries: { temporary: closing.temporaryEntry, permanent: closing.permanentEntry, opening: closing.openingEntry } }} />}
          {!active && !closing && <p className="text-slate-500">این سال بدون انتقال مانده بسته شده است.</p>}
          {active && admin && <ClosingPanel year={{ id: year.id, name: year.name, endDate: year.endDate.toISOString().slice(0,10) }} accounts={equityAccounts} storageKey={`hesaba-fiscal-close:${member.userId}:${member.organizationId}:${year.id}`} />}
        </article>
      </div>;
    })}
  </section>;
}
