"use client";

import { useState, useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { organizationFetch } from "@/lib/organization-fetch";

type Status = { available: boolean; model?: string; error?: string };

export function ModelStatus() {
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await organizationFetch("/api/ai/status", {cache:"no-store", signal:controller.signal});
        const data = await response.json();
        if (!controller.signal.aborted) setStatus(data);
      } catch {
        if (!controller.signal.aborted) setStatus({available:false, error:"بررسی اتصال انجام نشد."});
      }
    }
    void check();
    return () => controller.abort();
  }, [revision]);
  return <div className="text-xs" role="status">
    <div className="flex items-center justify-end gap-2">
      <Badge tone={status ? status.available ? "success" : "warning" : "neutral"}>
        {status ? status.available ? "آماده" : "قطع اتصال" : "بررسی اتصال…"}
      </Badge>
      <bdi dir="ltr">{status?.model ?? "Ollama"}</bdi>
      <button type="button" disabled={!status} aria-label="بررسی دوباره اتصال" title="بررسی دوباره اتصال"
        className="rounded-lg p-2 hover:bg-slate-100" onClick={()=>{setStatus(null);setRevision(n=>n+1);}}>
        <RefreshCw size={15} className={status ? "" : "motion-safe:animate-spin"}/>
      </button>
    </div>
    {status && !status.available && <p className="mt-1 max-w-xs leading-6 text-amber-800">{status.error} گزارش‌ها بدون مدل هم کار می‌کنند.</p>}
  </div>;
}
