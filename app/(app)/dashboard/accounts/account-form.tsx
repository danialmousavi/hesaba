"use client";

import { organizationFetch } from "@/lib/organization-fetch";
import { Modal } from "@/components/ui/overlays";
import { Button } from "@/components/ui/primitives";
import { useState, type FormEvent } from "react";

export const labels = { ASSET: "دارایی", LIABILITY: "بدهی", EQUITY: "سرمایه", REVENUE: "درآمد", EXPENSE: "هزینه" };
export type Account = { id: string; code: string; name: string; parentId: string | null; type: keyof typeof labels; isActive: boolean };
export type Action = { mode: "create"; parent?: Account } | { mode: "edit" | "toggle"; account: Account };

export function digits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) % 16));
}

export function AccountForm({ action, accounts, close, saved }: {
  action: Action;
  accounts: Account[];
  close: () => void;
  saved: (message: string) => void;
}) {
  const account = action.mode === "create" ? null : action.account;
  const parent = action.mode === "create" ? action.parent : null;
  const [type, setType] = useState<string>(parent?.type ?? account?.type ?? "ASSET");
  const [code, setCode] = useState(account?.code ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const toggle = action.mode === "toggle";
  const title = toggle ? (account?.isActive ? "غیرفعال‌کردن حساب" : "فعال‌کردن حساب")
    : account ? "ویرایش حساب" : parent ? "ایجاد زیرحساب" : "ایجاد حساب";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const fields = { code, name: String(data.get("name") ?? "").trim() };
    const body = toggle ? { isActive: !account?.isActive } : account ? fields
      : { ...fields, type, parentId: data.get("parentId") || null };
    setError("");
    setPending(true);
    try {
      const response = await organizationFetch(account ? "/api/ledger-accounts/" + encodeURIComponent(account.id) : "/api/ledger-accounts", {
        method: account ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "ثبت تغییرات انجام نشد."); return; }
      saved("حساب «" + result.account.name + "» " + (toggle ? (result.account.isActive ? "فعال شد." : "غیرفعال شد.") : account ? "ویرایش شد." : "ایجاد شد."));
    } catch { setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(false); }
  }

  return <Modal title={title} description={toggle ? "وضعیت حساب را پیش از تأیید بررسی کنید." : account ? "نوع و والد حساب ثابت می‌مانند." : "کد حساب باید در سازمان یکتا باشد."} open onOpenChange={open => { if (!open && !pending) close(); }}>
    <form className="space-y-5 text-sm" onSubmit={submit}>
      {toggle && account ? <p className="leading-8">حساب «{account.code} · {account.name}» {account.isActive ? "غیرفعال" : "فعال"} شود؟</p> : <>
        <label className="block">نام حساب<input name="name" className="hs-field mt-2" defaultValue={account?.name} minLength={2} maxLength={100} required /></label>
        <label className="block">کد حساب<input name="code" className="hs-field mt-2" dir="ltr" inputMode="numeric" pattern="[0-9]{1,20}" maxLength={20} required value={code} onChange={event => setCode(digits(event.target.value))} />
          <span className="mt-1 block text-xs text-slate-500">۱ تا ۲۰ رقم فارسی یا انگلیسی</span>
        </label>
        {!account && <>
          <label className="block">نوع حساب<select className="hs-field mt-2" value={type} onChange={event => setType(event.target.value)}>
            {Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label className="block">حساب والد<select key={type} name="parentId" className="hs-field mt-2" defaultValue={parent?.type === type ? parent.id : ""}>
            <option value="">بدون والد (حساب اصلی)</option>
            {accounts.filter(a => a.isActive && a.type === type).map(a => <option key={a.id} value={a.id}>{a.code} — {a.name}</option>)}
          </select></label>
        </>}
      </>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      <div className="flex gap-3 border-t border-slate-100 pt-4">
        <Button type="submit" variant={toggle && account?.isActive ? "danger" : "primary"} loading={pending}>{toggle ? "تأیید" : account ? "ذخیره تغییرات" : title}</Button>
        <Button variant="outline" disabled={pending} onClick={close}>انصراف</Button>
      </div>
    </form>
  </Modal>;
}
