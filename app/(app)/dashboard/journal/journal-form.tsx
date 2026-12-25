"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";

import { Balance } from "./journal-lines";
import { MoneyInput } from "@/components/ui/fields";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import DatePicker, { DateObject } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import gregorian from "react-date-object/calendars/gregorian";
import persianFa from "react-date-object/locales/persian_fa";
import gregorianEn from "react-date-object/locales/gregorian_en";

type Line = { key: number; accountId: string; side: "debit" | "credit"; amount: string; description: string };
type Initial = { id: string; number: number; date: string; description: string; lines: { accountId: string; debit: string; credit: string; description: string | null }[] };
const field = "hs-field mt-2";
const normalize = (value: string) => value.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));

export function JournalForm({ year, accounts, initial }: { year: { id: string; name: string }; accounts: { id: string; name: string; code: string; isActive?: boolean }[]; initial?: Initial }) {
  const router = useRouter();
  const [date, setDate] = useState<DateObject | null>(() => initial ? new DateObject({ date: initial.date, format: "YYYY-MM-DD", calendar: gregorian, locale: gregorianEn }).convert(persian, persianFa) : null);
  const [lines, setLines] = useState<Line[]>(() => initial ? initial.lines.map((line, index) => ({ key: index, accountId: line.accountId, side: line.debit !== "0" ? "debit" : "credit", amount: line.debit !== "0" ? line.debit : line.credit, description: line.description ?? "" })) : [{ key: 0, accountId: "", side: "debit", amount: "", description: "" }, { key: 1, accountId: "", side: "credit", amount: "", description: "" }]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  function update(key: number, patch: Partial<Line>) { setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line)); }
  const total = (side: Line["side"]) => lines.filter((line) => line.side === side).reduce((sum, line) => /^\d{1,20}$/.test(normalize(line.amount)) ? sum + BigInt(normalize(line.amount)) : sum, 0n);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setMessage("");
    if (!date?.isValid) { setMessage("تاریخ سند را انتخاب کنید."); return; }
    const number = Number(normalize(String(data.get("number") ?? "")));
    const payload = { fiscalYearId: year.id, number, date: new DateObject(date).convert(gregorian, gregorianEn).format("YYYY-MM-DD"), description: data.get("description"), lines: lines.map((line) => ({ accountId: line.accountId, description: line.description, debit: line.side === "debit" ? normalize(line.amount).replace(/^0+(?=\d)/, "") : "0", credit: line.side === "credit" ? normalize(line.amount).replace(/^0+(?=\d)/, "") : "0" })) };
    if (!Number.isSafeInteger(number) || number < 1 || number > 2147483647 || lines.some((line) => !line.accountId || !/^\d{1,20}$/.test(normalize(line.amount)) || BigInt(normalize(line.amount)) === 0n)) { setMessage("شمارهٔ سند، حساب و مبلغ مثبت هر ردیف را بررسی کنید."); return; }
    setPending(true);
    try {
      const editPayload = { number: payload.number, date: payload.date, description: payload.description, lines: payload.lines };
      const response = await fetch(initial ? `/api/journal-entries/${encodeURIComponent(initial.id)}` : "/api/journal-entries", { method: initial ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(initial ? editPayload : payload) });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error || "ایجاد پیش‌نویس انجام نشد."); return; }
      const id = initial?.id ?? result.entry.id;
      router.push("/dashboard/journal?focus=" + id + "#journal-" + id);
      router.refresh();
    } catch { setMessage("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(false); }
  }
  const debit = total("debit");
  const credit = total("credit");
  const difference = debit > credit ? debit - credit : credit - debit;
  function addLine(balance = false) {
    setLines(current => [...current, {
      key: Math.max(...current.map(line => line.key), -1) + 1,
      accountId: "", side: debit > credit ? "credit" : "debit",
      amount: balance ? String(difference) : "", description: "",
    }]);
  }
  return <form onSubmit={submit} className="space-y-6 text-sm">
    <p className="font-bold text-teal-700">سال مالی · {year.name}</p>
    <div className="grid grid-cols-[1fr_1.2fr_3fr] gap-4">
      <label>شمارهٔ سند<input name="number" defaultValue={initial?.number} inputMode="numeric" className={field} required /></label>
      <div><label className="block" htmlFor="journal-date">تاریخ سند</label><DatePicker id="journal-date" value={date} onChange={setDate} calendar={persian} locale={persianFa} format="YYYY/MM/DD" inputClass={field} containerClassName="w-full" editable={false} placeholder="انتخاب تاریخ شمسی" /></div>
      <label>شرح سند<input name="description" defaultValue={initial?.description} maxLength={500} className={field} required /></label>
    </div>
    <fieldset className="min-w-0 space-y-3">
      <legend className="font-bold">ردیف‌های سند</legend>
      {lines.map((line,index) => <div key={line.key} className="grid grid-cols-[auto_1.5fr_auto_1fr_1fr_auto] items-end gap-3 rounded-xl bg-slate-50 p-3 text-xs">
        <span className="pb-3 text-slate-500">{(index+1).toLocaleString("fa-IR")}</span>
        <label className="min-w-0">حساب<select value={line.accountId} onChange={(event) => update(line.key, { accountId: event.target.value })} className={field} required><option value="">انتخاب حساب</option>{accounts.map((account) => <option key={account.id} value={account.id} disabled={account.isActive === false}>{account.code} — {account.name}{account.isActive === false ? " (غیرفعال)" : ""}</option>)}</select></label>
        <div>نوع مبلغ
          <div className="mt-2 flex rounded-xl border border-slate-200 bg-white p-1">
            {(["debit","credit"] as const).map(side => <button key={side} type="button" aria-pressed={side === line.side}
              onClick={() => update(line.key,{side})}
              className={"rounded-lg px-3 py-2 font-bold " + (side !== line.side ? "text-slate-500" : side === "debit" ? "bg-blue-100 text-blue-800" : "bg-violet-100 text-violet-800")}>
              {side === "debit" ? "بدهکار" : "بستانکار"}
            </button>)}
          </div>
        </div>
        <label className="min-w-0 space-y-2"><span className="block">مبلغ</span>
          <MoneyInput unit="ریال" value={line.amount} onChange={amount => update(line.key,{amount})} required />
        </label>
        <label className="min-w-0">شرح ردیف (اختیاری)<input className={field} value={line.description} onChange={event => update(line.key,{description:event.target.value})} maxLength={500} /></label>
        <button type="button" aria-label={"حذف ردیف "+(index+1)} disabled={lines.length <= 1} className="rounded-lg p-3 text-rose-600 hover:bg-rose-50 disabled:opacity-30" onClick={() => setLines(current => current.filter(item => item.key !== line.key))}><Trash2 size={16}/></button>
      </div>)}
      <div className="flex gap-4 font-bold text-teal-700">
        <button type="button" disabled={lines.length >= 100} onClick={() => addLine()}>+ افزودن ردیف</button>
        {difference > 0n && String(difference).length <= 20 && lines.length < 100 && <button type="button" onClick={() => addLine(true)}>افزودن ردیف به مبلغ اختلاف</button>}
      </div>
    </fieldset>
    <Balance debit={debit} credit={credit} />
    {message && <p role="alert" className="text-rose-700">{message}</p>}
    <div className="flex items-center justify-between">
      <p className="text-slate-500">پیش‌نویس نامتوازن هم قابل ذخیره است.</p>
      <button disabled={pending} className="rounded-xl bg-teal-700 px-5 py-3 font-bold text-white disabled:opacity-50">{pending ? "در حال ذخیره…" : "ذخیره پیش‌نویس"}</button>
    </div>
  </form>;
}
