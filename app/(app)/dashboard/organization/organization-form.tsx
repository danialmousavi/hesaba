"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { organizationFetch } from "@/lib/organization-fetch";
import { Button, Input } from "@/components/ui/primitives";
import { SettingsFeedback } from "../settings-feedback";

export function OrganizationForm({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [value,setValue] = useState(name);
  const [saved,setSaved] = useState(name);
  const [pending,setPending] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const changed = value.trim() !== saved;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed || pending) return;
    if (value.trim().length < 2) { setError("نام سازمان باید دست‌کم ۲ نویسه باشد."); return; }
    setPending(true); setError(""); setMessage("");
    try {
      const response = await organizationFetch("/api/organization", {
        method:"PATCH", headers:{"content-type":"application/json"},
        body: JSON.stringify({organizationId:id,name:value.trim()}),
      });
      const data = await response.json();
      if (!response.ok) { setError(data.error || "ویرایش سازمان انجام نشد."); return; }
      setSaved(data.organization.name); setValue(data.organization.name);
      setMessage("نام سازمان ذخیره شد."); router.refresh();
    } catch { setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(false); }
  }
  return <form className="space-y-4" onSubmit={submit}>
    <label className="block">نام سازمان<Input className="mt-2" name="name" disabled={pending} value={value}
      onChange={event => { setValue(event.target.value); setError(""); setMessage(""); }} required maxLength={100} /></label>
    <SettingsFeedback error={error} message={message} />
    <div className="flex gap-2">
      <Button type="submit" loading={pending} disabled={!changed}><Save size={16}/>ذخیره تغییرات</Button>
      {changed && <Button disabled={pending} variant="outline" onClick={() => { setValue(saved); setError(""); }}>انصراف</Button>}
    </div>
  </form>;
}
