"use client";

import { organizationFetch as fetch } from "@/lib/organization-fetch";

import { Button } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlays";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function CloseYearButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function closeYear() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/fiscal-years/${encodeURIComponent(id)}/close`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "بستن سال مالی انجام نشد."); return; }
      setConfirming(false);
      router.refresh();
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
    } finally { setPending(false); }
  }

  return <Modal title="بستن سال بدون انتقال مانده" description={"سال مالی «"+name+"» بسته می‌شود. در حال حاضر امکان بازگشایی وجود ندارد."}
    open={confirming} onOpenChange={value => { if (!pending) { setError(""); setConfirming(value); } }}
    trigger={<Button variant="outline" className="text-red-700">بستن سال بدون انتقال مانده</Button>}>
    <p className="rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-950">
      هیچ سند اختتامیه یا افتتاحیه‌ای ایجاد نمی‌شود. اگر می‌خواهید مانده‌ها به سال بعد منتقل شوند، انصراف دهید و «اختتامیه و انتقال مانده» را انتخاب کنید.
    </p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="mt-5 flex gap-3">
      <Button variant="outline" disabled={pending} onClick={() => setConfirming(false)}>انصراف</Button>
      <Button variant="danger" loading={pending} onClick={closeYear}>تأیید بستن</Button>
    </div>
  </Modal>;
}
