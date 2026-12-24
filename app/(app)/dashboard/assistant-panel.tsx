"use client";

import { Sparkles, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { organizationFetch } from "@/lib/organization-fetch";

export function AssistantPanel({ yearId, name }: { yearId?: string; name: string }) {
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(message: string) {
    setBusy(true);
    setError("");
    setAnswer("");
    try {
      const response = await organizationFetch("/api/ai/chat", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, fiscalYearId: yearId }),
      });
      const body = await response.json();
      if (!response.ok || body.kind !== "report") throw new Error(body.error || "گزارش آماده نشد.");
      setAnswer(body.content);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "دریافت گزارش انجام نشد.");
    } finally { setBusy(false); }
  }

  return <section className="flex min-w-0 flex-col gap-4 rounded-2xl border border-violet-200 bg-linear-to-bl from-violet-100 via-violet-50 to-white p-5">
    <h2 className="flex items-center gap-2 font-modam text-lg font-bold text-violet-950">
      <span className="rounded-xl bg-ai p-2 text-white"><Sparkles size={20} /></span>دستیار حسابا
    </h2>
    <p className="text-sm leading-7 text-violet-950">گزارش کل سال مالی «{name}» را همین‌جا ببینید.</p>
    {yearId ? <div className="grid gap-2">
      {["خلاصه عملکرد سال را بگو", "تراز آزمایشی را نشان بده"].map(question =>
        <button key={question} type="button" disabled={busy} onClick={() => ask(question)}
          className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-violet-100 bg-white px-3 text-start text-sm text-violet-950 hover:border-violet-400 disabled:opacity-60">
          {question}<ArrowLeft size={16} />
        </button>)}
    </div> : <p className="text-sm text-violet-800">در پیش‌نمایش، گزارش واقعی دریافت نمی‌شود.</p>}
    <div role="status" className="text-sm leading-7 wrap-anywhere">{busy ? "در حال دریافت گزارش…" : answer}</div>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    <Link href="/dashboard/assistant" className="hs-button mt-auto" data-variant="ai">ورود به گفت‌وگو <ArrowLeft size={17} /></Link>
  </section>;
}
