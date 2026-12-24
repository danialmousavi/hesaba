import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/overlays";
import { MoneyInput } from "@/components/ui/fields";
import { Button, Select } from "@/components/ui/primitives";
import { organizationFetch } from "@/lib/organization-fetch";
import { available, dateText, Pages, positive, rial, usePage, type Entry, type Invoice, type Page } from "./shared";

type Purchase = Invoice & { supplierReference: string };

export function PurchaseAllocation({payment,close}:{payment:Entry;close:()=>void}) {
  const [page,setPage] = useState(1);
  const [invoiceId,select] = useState("");
  const [amount,setAmount] = useState("");
  const [requestKey,setKey] = useState("");
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const params = new URLSearchParams({partyId:payment.partyId,fiscalYearId:payment.fiscalYearId,page:String(page),pageSize:"15"});
  const {data,status} = usePage<Page & {invoices:Purchase[]}>("/api/supplier-payments/invoices?" + params);
  const choices = data?.invoices.filter(i => i.date <= payment.date && i.remaining !== "0" && !payment.purchases?.some(p => p.invoiceId === i.id));
  const selected = choices?.find(i => i.id === invoiceId);
  const remaining = available(payment);
  const limit = selected && BigInt(selected.remaining) < remaining ? BigInt(selected.remaining) : remaining;
  const valid = selected && positive(amount) && BigInt(amount) <= limit;
  async function submit() {
    if (!valid || pending) return;
    if (!crypto.randomUUID) return setError("برای ثبت امن، برنامه را در localhost یا با HTTPS باز کنید.");
    const key = requestKey || crypto.randomUUID();
    setKey(key); setPending(true); setError("");
    try {
      const response = await organizationFetch("/api/supplier-payments/" + payment.id + "/allocations", {
        method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({invoiceId,amount,requestKey:key}),
      });
      const body = await response.json();
      if (response.status >= 500) throw Error();
      if (!response.ok) {
        setError(body.error || "تخصیص انجام نشد. مانده‌ها را بررسی کنید.");
        if (!requestKey) setKey("");
        return;
      }
      toast.success("پرداخت به فاکتور خرید تخصیص یافت."); close();
    } catch { setError("نتیجه نامشخص است. همین درخواست را دوباره بررسی کنید یا پنجره را ببندید و سوابق را ببینید."); }
    finally { setPending(false); }
  }
  return <Modal open onOpenChange={open => { if (!open && !pending) close(); }} title="تخصیص پرداخت به خرید"
    description="تخصیص، پرداخت قبلی را به فاکتور وصل می‌کند. سند یا پرداخت جدیدی ایجاد نمی‌شود.">
    <div className="space-y-4 text-sm leading-7 wrap-anywhere">
      <div className="rounded-2xl bg-violet-50 p-4 text-violet-950">
        <p>{payment.party.name} · {dateText(payment.date)}</p><strong>مانده پرداخت {rial(remaining)}</strong>
      </div>
      {status}
      {data && <fieldset className="min-w-0 space-y-3" disabled={!!requestKey}>
        <label className="grid gap-1">فاکتور خرید<Select value={invoiceId} onChange={e => {select(e.target.value); setAmount(""); setError("");}}>
          <option value="">انتخاب فاکتور</option>
          {choices?.map(i => <option key={i.id} value={i.id}>{i.supplierReference} · {dateText(i.date)} · {rial(i.remaining)}</option>)}
        </Select></label>
        {!choices?.length && <p>در این صفحه خرید واجد شرایطی نیست. فاکتور باید در همان سال مالی، تا تاریخ پرداخت و دارای مانده باشد. هر پرداخت فقط یک بار به هر فاکتور وصل می‌شود.</p>}
        <Pages data={data} change={p => {setPage(p); select(""); setAmount(""); setError("");}}/>
        {selected && <>
          <p>مانده خرید {rial(selected.remaining)}</p>
          <div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor="purchase-share">مبلغ تخصیص</label>
            <Button variant="ghost" onClick={() => setAmount(String(limit))}>حداکثر {rial(limit)}</Button></div>
          <MoneyInput id="purchase-share" unit="ریال" value={amount} onChange={setAmount}/>
          {amount && !valid && <p className="text-red-700">مبلغ باید مثبت و در محدوده مانده پرداخت و خرید باشد.</p>}
          {valid && <p>مانده خرید پس از تخصیص {rial(BigInt(selected.remaining)-BigInt(amount))}</p>}
        </>}
      </fieldset>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <Button disabled={!valid} className="w-full" loading={pending} onClick={submit}>{requestKey && error ? "بررسی دوباره همین درخواست" : "تأیید تخصیص"}</Button>
    </div>
  </Modal>;
}
