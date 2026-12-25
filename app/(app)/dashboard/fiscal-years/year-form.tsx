"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PersianDatePicker } from '@/components/ui/fields';
import { Button } from '@/components/ui/primitives';
import { DateObject } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import gregorian from "react-date-object/calendars/gregorian";
import persianFa from "react-date-object/locales/persian_fa";
import gregorianEn from "react-date-object/locales/gregorian_en";

const iso = (date: DateObject) => new DateObject(date).convert(gregorian, gregorianEn).format("YYYY-MM-DD");

export function FiscalYearForm({today,next}:{today:string;next:string|null}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  function suggest() {
    const start = new DateObject({date:next ?? today, format:"YYYY-MM-DD", calendar:gregorian,locale:gregorianEn}).convert(persian,persianFa);
    if (!next) start.setDay(1).setMonth(1);
    setStartDate(iso(start));
    setName("سال مالی " + start.format("YYYY"));
    setEndDate(iso(start.add(1,"year").subtract(1,"day")));
    setMessage("");
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!startDate || !endDate || endDate <= startDate) {
      setMessage("هر دو تاریخ را انتخاب کنید. پایان سال باید بعد از شروع باشد.");
      return;
    }
    setMessage(""); setPending(true);
    try {
      const response = await fetch("/api/fiscal-years", { method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({name:name.trim(),startDate,endDate}) });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error || "ثبت سال مالی انجام نشد."); return; }
      router.refresh();
    } catch { setMessage("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(false); }
  }
  return <form className="hs-panel space-y-5 p-6" onSubmit={submit}>
    <div className="flex items-center justify-between">
      <h2 className="text-lg font-bold">ایجاد سال مالی</h2>
      <Button variant="outline" onClick={suggest} disabled={pending}>{next ? "پیشنهاد دورهٔ بعدی" : "پیشنهاد سال شمسی جاری"}</Button>
    </div>
    <div className="grid grid-cols-3 gap-4">
      <label>نام سال مالی<input className="hs-field mt-2" value={name} onChange={e=>setName(e.target.value)} name="name" minLength={2} maxLength={100} placeholder="مثلاً سال مالی ۱۴۰۵" required /></label>
      <div><label className="mb-2 block" htmlFor="fiscal-start">تاریخ شروع</label>
        <PersianDatePicker id="fiscal-start" value={startDate} onChange={setStartDate} placeholder="انتخاب تاریخ شروع" /></div>
      <div><label className="mb-2 block" htmlFor="fiscal-end">تاریخ پایان</label>
        <PersianDatePicker id="fiscal-end" value={endDate} onChange={setEndDate} min={startDate} placeholder="انتخاب تاریخ پایان" /></div>
    </div>
    {message && <p role="alert" className="text-red-700">{message}</p>}
    <Button type="submit" loading={pending}>ایجاد سال مالی</Button>
  </form>;
}
