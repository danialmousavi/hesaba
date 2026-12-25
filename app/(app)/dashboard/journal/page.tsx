import { ChevronDown, FileText } from "lucide-react";
import { JournalLines, amount } from "./journal-lines";
import Link from "next/link";
import { headers } from "next/headers";
import { readOrganizationPage } from "@/lib/organization-page";
import { OrganizationContextError } from "@/lib/organization-context";
import { JournalForm } from "./journal-form";
import { PostJournalButton } from "./post-journal-button";
import { DeleteDraftButton } from "./delete-draft-button";
import { ReverseJournal } from "./reverse-journal";
import { JournalFilters } from "./journal-filters";
import { JournalFocus } from "./journal-focus";
import { GET as getJournals } from "@/app/api/journal-entries/route";

export const instant = false;

export default async function JournalPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const requestHeaders = await headers();
  const search = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) if (key !== "create" && key !== "focus" && key !== "pageSize" && value !== undefined) for (const part of Array.isArray(value) ? value : [value]) params.append(key, part);
  params.set("pageSize", "15");
  const listResponse = await getJournals(new Request(`http://localhost/api/journal-entries?${params}`, { headers: requestHeaders }));
  const list = await listResponse.json() as { entries?: { id: string }[]; total?: number; page?: number; organizationId?: string; error?: string };
  const focus = typeof search.focus === "string" && /^c[a-z0-9]{1,100}$/i.test(search.focus) ? search.focus : null;
  const ids = [...new Set([...(focus ? [focus] : []), ...(list.entries ?? []).map((item) => item.id)])];
  const { member, data: { allYears, accounts, fetched } } = await readOrganizationPage(async (tx, member) => {
    if (list.organizationId && list.organizationId !== member.organizationId) throw new OrganizationContextError(409, "سازمان تغییر کرده است.");
    const [allYears, accounts, fetched] = await Promise.all([
      tx.fiscalYear.findMany({ where: { organizationId: member.organizationId }, orderBy: { startDate: "desc" }, select: { id: true, name: true, status: true, startDate: true, endDate: true } }),
      tx.ledgerAccount.findMany({ where: { organizationId: member.organizationId, isActive: true }, orderBy: { code: "asc" }, select: { id: true, name: true, code: true } }),
      tx.journalEntry.findMany({ where: { organizationId: member.organizationId, id: { in: ids } }, select: { id: true, kind: true, number: true, date: true, description: true, status: true, fiscalYear: { select: { name: true, status: true } }, reversal: { select: { reversal: { select: { id: true, number: true, status: true, fiscalYear: { select: { name: true } } } } } }, reversalOf: { select: { source: { select: { id: true, number: true, fiscalYear: { select: { name: true } } } } } }, purchaseInvoice: { select: { id: true } }, invoiceCancellation: { select: { invoiceId: true } }, invoice: { select: { id: true } }, payment: { select: { id: true } }, financialTransaction: { select: { id: true } }, lines: { select: { id: true, debit: true, credit: true, description: true, account: { select: { name: true, code: true } } } } } }),
    ]);
    return { allYears, accounts, fetched };
  });
  const entries = ids.flatMap((id) => fetched.filter((entry) => entry.id === id));
  const years = allYears.filter((item) => item.status === "OPEN");
  const year = years[0];
  const currentPage = list.page ?? 1;
  const totalPages = Math.max(1, Math.ceil((list.total ?? 0) / 15));
  function pageHref(page: number) { const next = new URLSearchParams(params); next.delete("pageSize"); next.set("page", String(page)); return `/dashboard/journal?${next}`; }
  const initialFilters = { fiscalYearId: params.get("fiscalYearId") ?? undefined, status: params.get("status") ?? undefined, from: params.get("from") ?? undefined, to: params.get("to") ?? undefined, q: params.get("q") ?? undefined };
  const formatDate = (date: Date) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "UTC" }).format(date);
  const creating = search.create === "1";
  const canWrite = member.role !== "VIEWER";
  return <section className="space-y-5">
    <JournalFocus />
    <header className="flex items-center justify-between">
      <div>
        <p className="text-sm text-slate-500">حسابداری · {member.organization.name}</p>
        <h1 className="my-2 text-2xl font-bold">{creating ? "ایجاد پیش‌نویس" : "اسناد حسابداری"}</h1>
        <p className="text-sm text-slate-600">فقط اسناد ثبت‌شده در ماندهٔ حساب‌ها اثر دارند.</p>
      </div>
      {creating ? <Link href="/dashboard/journal" className="text-teal-700">بازگشت به فهرست</Link> :
        canWrite && <Link className="rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white hover:bg-teal-800" href="/dashboard/journal?create=1">+ ایجاد پیش‌نویس</Link>}
    </header>
    {creating ? <div className="hs-panel p-6">{member.role === "VIEWER" ? <p className="mt-4 text-sm text-slate-600">نقش مشاهده‌گر اجازهٔ ایجاد سند ندارد.</p> : !year ? <p className="mt-4 text-sm leading-7 text-slate-600">ابتدا یک <Link href="/dashboard/fiscal-years" className="text-emerald-700 underline">سال مالی باز</Link> ایجاد کنید.</p> : accounts.length === 0 ? <p className="mt-4 text-sm leading-7 text-slate-600">ابتدا یک <Link href="/dashboard/accounts" className="text-emerald-700 underline">حساب فعال</Link> ایجاد کنید.</p> : <JournalForm year={year} accounts={accounts} />}</div> : <>
      <div className="hs-panel space-y-3 p-5">
        <JournalFilters key={JSON.stringify(initialFilters)} years={allYears.map(({ id, name, status }) => ({ id, name, status }))} initial={initialFilters} />
        {list.error ? <p role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{list.error}</p> : <p className="mt-4 text-sm text-slate-500">{(list.total ?? 0).toLocaleString("fa-IR")} سند · صفحه {currentPage.toLocaleString("fa-IR")} از {totalPages.toLocaleString("fa-IR")}</p>}
        {focus && !(list.entries ?? []).some((entry) => entry.id === focus) && entries.some((entry) => entry.id === focus) && <p className="mt-3 text-xs leading-6 text-slate-500">سند انتخاب‌شده از پیوند، علاوه بر نتایج فیلتر نمایش داده شده است.</p>}

      </div>
      {entries.length === 0 && !list.error && <p className="hs-panel p-10 text-center text-slate-500">سندی با این شرایط پیدا نشد.</p>}
      <div className="space-y-3">
        {entries.map(entry => {
          const lines = entry.lines.map(line => ({ ...line, debit: line.debit.toFixed(0), credit: line.credit.toFixed(0) }));
          const debit = lines.reduce((sum,line) => sum + BigInt(line.debit), 0n);
          const credit = lines.reduce((sum,line) => sum + BigInt(line.credit), 0n);
          const balanced = debit === credit && debit > 0n;
          const draft = entry.status === "DRAFT";
          return <details key={entry.id} id={"journal-" + entry.id} className="hs-panel group open:ring-1 open:ring-teal-300">
            <summary className="grid cursor-pointer list-none grid-cols-[auto_1fr_auto_auto_auto] items-center gap-5 rounded-xl p-5 text-sm hover:bg-slate-50">
              <FileText className="size-10 rounded-xl bg-teal-50 p-2 text-teal-700" />
              <span className="min-w-0">
                <strong className="block truncate">سند {entry.number} · {entry.description}</strong>
                <span className="mt-1 block text-xs text-slate-500">{formatDate(entry.date)} · {entry.fiscalYear.name} · {lines.length.toLocaleString("fa-IR")} ردیف</span>
              </span>
              <span className={draft ? "rounded-full bg-amber-50 px-3 py-1 text-amber-800" : "rounded-full bg-teal-50 px-3 py-1 text-teal-800"}>{draft ? "پیش‌نویس" : "ثبت‌شده"}</span>
              <span className="min-w-36 text-left font-bold">{balanced ? amount(debit) + " ریال" : "نامتوازن"}</span>
              <ChevronDown className="size-4 group-open:rotate-180" />
            </summary>
            <div className="space-y-4 border-t border-slate-100 p-5 text-sm">
              <p className="break-words">{entry.description}</p>
          {entry.kind !== "NORMAL" && <p className="mt-3 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">سند سیستمی {entry.kind === "OPENING" ? "افتتاحیه" : "اختتامیه"} است و برگشت مستقیم ندارد.</p>}
          {entry.reversal && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">سند برگشتی: <a className="underline" href={`#journal-${entry.reversal.reversal.id}`}>شمارهٔ {entry.reversal.reversal.number} · {entry.reversal.reversal.fiscalYear.name}</a> — {entry.reversal.reversal.status === "DRAFT" ? "پیش‌نویس" : "ثبت‌شده"}</p>}
          {entry.reversalOf && <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">برگشت سند <a className="underline" href={`#journal-${entry.reversalOf.source.id}`}>شمارهٔ {entry.reversalOf.source.number} · {entry.reversalOf.source.fiscalYear.name}</a></p>}

              <JournalLines lines={lines} />
              {draft && canWrite && entry.fiscalYear.status === "OPEN" && <div className="flex items-center gap-4">
                {!entry.reversalOf && <Link className="font-bold text-teal-700" href={"/dashboard/journal/"+entry.id+"/edit"}>ویرایش پیش‌نویس</Link>}
                {balanced ? <PostJournalButton id={entry.id} number={entry.number} lines={lines} description={[entry.fiscalYear.name, formatDate(entry.date), entry.description].join(" · ")} /> : <p className="text-amber-800">برای ثبت نهایی، سند را متوازن کنید.</p>}
                <DeleteDraftButton id={entry.id} number={entry.number} />
              </div>}
          {entry.kind === "NORMAL" && entry.status === "POSTED" && !entry.reversal && !entry.reversalOf && (entry.purchaseInvoice || entry.invoiceCancellation || entry.invoice || entry.payment || entry.financialTransaction ? <p className="mt-4 text-sm leading-7 text-slate-500">این سند به عملیات دیگری متصل است؛ برگشت آن از مسیر اصلاح همان عملیات انجام می‌شود.</p> : member.role !== "VIEWER" && <ReverseJournal id={entry.id} number={entry.number} sourceDate={entry.date.toISOString().slice(0, 10)} years={years.filter((item) => item.endDate >= entry.date).map((item) => ({ ...item, startDate: item.startDate.toISOString().slice(0, 10), endDate: item.endDate.toISOString().slice(0, 10) }))} lines={lines} />)}
            </div>
          </details>;
        })}
      </div>
        {!list.error && totalPages > 1 && <nav aria-label="صفحه‌بندی اسناد" className="mt-5 flex flex-wrap items-center gap-3 text-sm">{currentPage > 1 && <Link href={pageHref(currentPage - 1)} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold">صفحه قبل</Link>}{currentPage < totalPages && <Link href={pageHref(currentPage + 1)} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold">صفحه بعد</Link>}</nav>}
    </>}
  </section>;
}
