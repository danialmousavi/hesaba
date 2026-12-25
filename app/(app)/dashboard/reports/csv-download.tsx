"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { useState } from "react";

export function CsvDownload({ url, filename }: { url: string; filename: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(typeof data?.error === "string" ? data.error : "دریافت فایل انجام نشد. دوباره تلاش کنید.");
        return;
      }
      if (!response.headers.get("content-type")?.toLowerCase().startsWith("text/csv")) {
        setError("فایل گزارش معتبر نیست. دوباره تلاش کنید.");
        return;
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setPending(false);
    }
  }

  return <div className="flex flex-wrap items-center gap-3">
    <Button variant="outline" loading={pending} onClick={download}><Download size={16}/>دانلود CSV</Button>
    <span className="text-xs text-slate-500">فایل با اطلاعات لحظه دانلود ساخته می‌شود.</span>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}
