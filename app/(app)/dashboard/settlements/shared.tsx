import { useEffect, useState } from "react";
import { organizationFetch } from "@/lib/organization-fetch";
import { Button } from "@/components/ui/primitives";

export type Account = { id: string; code: string; name: string };
export type Props = {
  organization: string; incoming: boolean; storageKey: string; canWrite: boolean;
  parties: { id: string; name: string; linked: (Account & { isActive: boolean; hasChildren: boolean }) | null }[];
  accounts: Account[]; year: { id: string; name: string; startDate: string; endDate: string } | null;
};
export const methods = { CASH: "نقدی", BANK_TRANSFER: "انتقال بانکی", OTHER: "سایر" };
export type Method = keyof typeof methods;
export type Entry = {
  id: string; fiscalYearId: string; partyId: string; party: { name: string }; amount: string; date: string;
  method: Method; description: string | null; settlementAccount: Pick<Account,"name" | "code">;
  journalEntryId: string; journalEntry: { number: number }; open?: boolean;
  allocations: { invoiceId: string; amount: string; invoice: { number: number } }[];
  purchases?: { invoiceId: string; amount: string; reference: string }[];
};
export type Page = { page: number; pageSize: number; total: number };
export type Invoice = { id: string; date: string; remaining: string; total: string };
export const rial = (value: string | bigint) => BigInt(value).toLocaleString("fa-IR") + " ریال";
export const dateText = (date: string) => new Date(date).toLocaleDateString("fa-IR",{ dateStyle:"medium", timeZone:"UTC" });
export const available = (item: Entry) => BigInt(item.amount) - (item.purchases ?? []).reduce((n,a) => n + BigInt(a.amount),0n);
export const positive = (text: string) => /^[1-9]\d{0,19}$/.test(text);

export function usePage<T>(url: string, version = 0) {
  const [attempt,setAttempt] = useState(0);
  const [result,setResult] = useState<{ key: string; data?: T; error?: string }>();
  const key = url + ":" + version + ":" + attempt;
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await organizationFetch(url,{cache:"no-store",signal:controller.signal});
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "دریافت اطلاعات انجام نشد.");
        if (!controller.signal.aborted) setResult({key,data});
      } catch (e) {
        if (!controller.signal.aborted) setResult({key,error:e instanceof Error ? e.message : "خطای ارتباط با سرور"});
      }
    }
    void load();
    return () => controller.abort();
  }, [url,key]);
  const current = result?.key === key ? result : null;
  const refresh = () => setAttempt(n => n+1);
  const status = current?.error ? <div role="alert" className="space-y-2 text-sm text-red-800">
    <p>{current.error}</p><Button variant="outline" onClick={refresh}>تلاش دوباره</Button>
  </div> : !current && url ? <p role="status" className="p-3 text-sm">در حال دریافت اطلاعات…</p> : null;
  return {data:current?.data, status, refresh};
}

export function Pages({ data, change }: { data: Page; change: (page: number) => void }) {
  if (data.page === 1 && data.total <= data.pageSize) return null;
  return <div className="flex items-center justify-between gap-2 text-sm">
    <Button variant="outline" disabled={data.page <= 1} onClick={() => change(data.page-1)}>قبلی</Button>
    صفحه {data.page.toLocaleString("fa-IR")} از {Math.max(1,Math.ceil(data.total/data.pageSize)).toLocaleString("fa-IR")}
    <Button variant="outline" disabled={data.page * data.pageSize >= data.total} onClick={() => change(data.page+1)}>بعدی</Button>
  </div>;
}
