"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";

import { Button } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlays";
import { JournalLines, type JournalLine } from "./journal-lines";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function PostJournalButton({ id, number, lines, description }: { id: string; number: number; lines:JournalLine[]; description:string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function post() {
    setPending(true); setError("");
    try {
      const response = await fetch(`/api/journal-entries/${encodeURIComponent(id)}/post`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) { setError(data.error || "ثبت نهایی انجام نشد."); return; }
      setConfirming(false); router.refresh();
    } catch { setError("نتیجه نامشخص است. پیش از تلاش دوباره وضعیت سند را بررسی کنید."); }
    finally { setPending(false); }
  }

  return <Modal title={"پیش‌نمایش سند " + number.toLocaleString("fa-IR")} description={description}
    open={confirming} onOpenChange={v=>{if (!pending) {setConfirming(v);setError("");}}}
    trigger={<Button>ثبت نهایی سند</Button>}>
    <JournalLines lines={lines}/>
    <p className="mb-4 text-sm leading-7">با تأیید، سند در گزارش‌ها محاسبه می‌شود و دیگر قابل ویرایش نیست.</p>
    {error && <p role="alert" className="mb-3 text-sm text-red-800">{error}</p>}
    <div className="flex gap-2"><Button loading={pending} onClick={post}>تأیید ثبت نهایی</Button>
      <Button variant="outline" disabled={pending} onClick={()=>setConfirming(false)}>انصراف</Button></div>
  </Modal>;
}
