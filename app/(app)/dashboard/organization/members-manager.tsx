"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Users, UserPlus, UserMinus } from "lucide-react";
import { useRouter } from "next/navigation";
import { Badge, Button, Input, Select } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlays";
import { SettingsFeedback } from "../settings-feedback";
import { organizationFetch as fetch } from "@/lib/organization-fetch";

type Role = "ADMIN" | "ACCOUNTANT" | "VIEWER";
type Member = { id: string; userId: string; role: Role; createdAt: string; user: { name: string; email: string } };
const roles: Record<Role, string> = { ADMIN: "مدیر", ACCOUNTANT: "حسابدار", VIEWER: "مشاهده‌گر" };

export function MembersManager({ currentUserId, organizationId }: { currentUserId: string; organizationId:string }) {
  const router = useRouter();
  const [changing,setChanging] = useState<{member:Member; role:Role} | null>(null);
  const [result, setResult] = useState<{ members: Member[] } | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [removing, setRemoving] = useState<Member | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      try {
        const response = await fetch("/api/organization/members", { cache: "no-store", headers:{"x-expected-organization-id":organizationId}, signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "دریافت فهرست اعضا انجام نشد.");
        if (!controller.signal.aborted) { setResult(data); setError(""); }
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "ارتباط با سرور برقرار نشد.");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [revision,organizationId]);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    setError(""); setMessage(""); setPending("add");
    try {
      const response = await fetch("/api/organization/members", { method: "POST", headers: { "content-type": "application/json", "x-expected-organization-id":organizationId }, body: JSON.stringify({ email: data.get("email"), role: data.get("role") }) });
      const body = await response.json();
      if (!response.ok) { setError(body.error || "افزودن عضو انجام نشد."); return; }
      form.reset(); setMessage(`«${body.member.user.name}» به سازمان اضافه شد.`); setRevision((value) => value + 1);
    } catch { setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(null); }
  }

  async function changeRole(member: Member, role: Role) {
    if (role === member.role) return;
    setError(""); setMessage(""); setPending(`role:${member.id}`);
    try {
      const response = await fetch(`/api/organization/members/${encodeURIComponent(member.id)}`, { method: "PATCH", headers: { "content-type": "application/json", "x-expected-organization-id":organizationId }, body: JSON.stringify({ role }) });
      const body = await response.json();
      if (!response.ok) { setError(body.error || "تغییر نقش انجام نشد."); return; }
      setChanging(null);
      if (member.userId === currentUserId) router.refresh();
      setMessage(body.unchanged ? "نقش عضو تغییری نکرد." : `نقش «${body.member.user.name}» ذخیره شد.`); setRevision((value) => value + 1);
    } catch { setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(null); }
  }

  async function remove() {
    if (!removing) return;
    setError(""); setMessage(""); setPending(`remove:${removing.id}`);
    try {
      const response = await fetch(`/api/organization/members/${encodeURIComponent(removing.id)}`, { method: "DELETE", headers:{"x-expected-organization-id":organizationId} });
      const body = await response.json();
      if (!response.ok) { setError(body.error || "حذف دسترسی انجام نشد."); return; }
      if (removing.userId === currentUserId) router.refresh();
      setMessage(`دسترسی «${removing.user.name}» حذف شد.`); setRemoving(null); setRevision((value) => value + 1);
    } catch { setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(null); }
  }

  const options = Object.entries(roles).map(([value,label]) => <option key={value} value={value}>{label}</option>);
  const busy = pending !== null || loading;
  const target = removing ?? changing?.member;
  const onlyAdmin = result?.members.filter(m => m.role === "ADMIN").length === 1;
  return <section className="hs-panel space-y-5">
    <div>
      <h2 className="flex items-center gap-2 text-lg font-bold"><Users size={20} className="text-emerald-700"/>اعضای سازمان
        {result && <Badge>{result.members.length.toLocaleString("fa-IR")} نفر</Badge>}
      </h2>
      <p className="mt-2 text-slate-500">برای افزودن عضو، ایمیلی را وارد کنید که قبلاً در حسابا ثبت‌نام کرده است.</p>
    </div>
    <form onSubmit={add} className="grid grid-cols-[2fr_1fr_auto] items-end gap-3 rounded-xl bg-slate-50 p-4 pe-24">
      <label>ایمیل عضو<Input name="email" type="email" required maxLength={320} dir="ltr" placeholder="name@example.com" className="mt-2"/></label>
      <label>نقش<Select name="role" defaultValue="VIEWER" className="mt-2">{options}</Select></label>
      <Button type="submit" disabled={busy || !result} loading={pending === "add"}><UserPlus size={16}/>افزودن عضو</Button>
    </form>
    {!target && <SettingsFeedback error={error} message={message}/>}
    {error && !target && <Button variant="outline" disabled={busy} onClick={() => setRevision(v=>v+1)}>بازخوانی فهرست</Button>}
    {loading ? <p role="status">در حال دریافت فهرست اعضا…</p> : result && <ul className="divide-y divide-slate-100">
      {result.members.map(member => {
        const protectedAdmin = onlyAdmin && member.role === "ADMIN";
        return <li key={member.id} className="flex items-center gap-4 py-3 pe-24">
          <span className="grid size-11 place-items-center rounded-xl bg-emerald-50 font-bold text-emerald-800">{Array.from(member.user.name)[0]}</span>
          <div className="min-w-0 flex-1">
            <p className="break-words font-bold">{member.user.name} {member.userId === currentUserId && <Badge tone="success">شما</Badge>}</p>
            <bdi className="block break-all text-right text-xs text-slate-500" dir="ltr">{member.user.email}</bdi>
          </div>
          {protectedAdmin && <span className="text-xs text-slate-500">تنها مدیر سازمان</span>}
          <div className="w-40"><Select aria-label={"نقش "+member.user.name} value={member.role} disabled={busy || protectedAdmin}
            onChange={event => { setError(""); setMessage(""); setChanging({member,role:event.target.value as Role}); }}>{options}</Select></div>
          <Button variant="ghost" className="text-rose-700" disabled={busy || protectedAdmin}
            onClick={() => {setError(""); setMessage(""); setRemoving(member);}}><UserMinus size={16}/>حذف دسترسی</Button>
        </li>;
      })}
    </ul>}
    {target && <Modal title={removing ? "حذف دسترسی عضو" : "تغییر نقش عضو"}
      description={changing ? `نقش «${target.user.name}» از ${roles[target.role]} به ${roles[changing.role]} تغییر کند؟` :
        `دسترسی «${target.user.name}» به سازمان حذف می‌شود. اطلاعات مالی سازمان باقی می‌ماند.`}
      open onOpenChange={open => {if (!open && !pending) {setRemoving(null); setChanging(null); setError("");}}}>
      <p className="mb-4 break-all text-right text-slate-600" dir="ltr">{target.user.email}</p>
      <SettingsFeedback error={error}/>
      <div className="mt-4 flex gap-3">
        <Button variant="outline" disabled={!!pending} onClick={() => {setRemoving(null); setChanging(null); setError("");}}>انصراف</Button>
        <Button variant={removing ? "danger" : "primary"} loading={!!pending}
          onClick={() => changing ? changeRole(changing.member,changing.role) : remove()}>{removing ? "حذف دسترسی" : "تأیید تغییر نقش"}</Button>
      </div>
    </Modal>}
  </section>;
}
