"use client";

import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, UserRound, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { Badge, Button, Input, Skeleton } from "@/components/ui/primitives";
import { SettingsFeedback } from "../settings-feedback";
import { authClient } from "@/lib/auth-client";

type Profile = { id: string; name: string; email: string; emailVerified: boolean; createdAt: string };

export function ProfileSettings() {
  const router = useRouter();
  const [passwordMessage,setPasswordMessage] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState("");
  const [profilePending, setProfilePending] = useState(false);
  const [passwordPending, setPasswordPending] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [message, setMessage] = useState("");

  async function loadProfile() {
    setLoadError("");
    try {
      const response = await window.fetch("/api/profile", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "دریافت پروفایل انجام نشد.");
      setProfile(body.profile);
    } catch (error) { setLoadError(error instanceof Error ? error.message : "ارتباط با سرور برقرار نشد."); }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadProfile(); }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    setMessage("");
    if (!name) { setProfileError("نام را وارد کنید."); return; }
    setProfileError(""); setMessage(""); setProfilePending(true);
    try {
      const { error } = await authClient.updateUser({ name });
      if (error) { setProfileError("ذخیرهٔ نام انجام نشد. دوباره تلاش کنید."); return; }
      await loadProfile(); router.refresh(); setMessage("نام پروفایل ذخیره شد.");
    } catch { setProfileError("ارتباط با سرویس پروفایل برقرار نشد. دوباره تلاش کنید."); }
    finally { setProfilePending(false); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? ""), newPassword = String(data.get("newPassword") ?? ""), confirmation = String(data.get("confirmation") ?? "");
    setPasswordMessage("");
    if (newPassword.length < 8) { setPasswordError("رمز جدید باید دست‌کم ۸ کاراکتر باشد."); return; }
    if (newPassword !== confirmation) { setPasswordError("تکرار رمز جدید با رمز جدید یکسان نیست."); return; }
    setPasswordError(""); setPasswordPending(true);
    try {
      const { error } = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: data.has("revokeOtherSessions") });
      if (error) { setPasswordError(error.code === "INVALID_PASSWORD" ? "رمز فعلی درست نیست." : "تغییر رمز انجام نشد. رمز فعلی را بررسی کنید و دوباره تلاش کنید."); return; }
      form.reset(); setPasswordMessage("رمز عبور با موفقیت تغییر کرد.");
    } catch { setPasswordError("ارتباط با سرویس تغییر رمز برقرار نشد. دوباره تلاش کنید."); }
    finally { setPasswordPending(false); }
  }

  if (loadError) return <div className="space-y-3"><SettingsFeedback error={loadError}/><Button variant="outline" onClick={loadProfile}>تلاش دوباره</Button></div>;
  if (!profile) return <div role="status" aria-label="در حال دریافت پروفایل"><Skeleton className="h-64 w-full"/></div>;
  return <div className="grid items-start gap-5 lg:grid-cols-2">
    <section className="hs-panel space-y-5">
      <div className="flex items-center gap-4 rounded-2xl bg-emerald-950 p-5 text-white">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-emerald-200 text-2xl font-bold text-emerald-950">{Array.from(profile.name.trim())[0]}</span>
        <div className="min-w-0">
          <h2 className="break-words text-lg font-bold">{profile.name}</h2>
          <p className="mt-1 text-xs text-emerald-100">عضو از {new Intl.DateTimeFormat("fa-IR",{dateStyle:"long",timeZone:"Asia/Tehran"}).format(new Date(profile.createdAt))}</p>
        </div>
      </div>
      <h3 className="flex items-center gap-2 text-base font-bold"><UserRound size={20} className="text-emerald-700"/>اطلاعات پروفایل</h3>
      <form className="space-y-4" onSubmit={updateProfile} onChange={() => {setMessage(""); setProfileError("");}}>
        <label className="block">نام نمایشی<Input key={profile.name} name="name" disabled={profilePending} required maxLength={150} defaultValue={profile.name} className="mt-2"/></label>
        <label className="block"><span className="flex items-center justify-between">ایمیل ورود<Badge tone={profile.emailVerified ? "success" : "neutral"}>{profile.emailVerified ? "تأییدشده" : "تأییدنشده"}</Badge></span>
          <Input value={profile.email} readOnly dir="ltr" className="mt-2 bg-slate-50 text-slate-600"/>
        </label>
        <p className="text-xs text-slate-500">ایمیل ورود در این صفحه قابل تغییر نیست.</p>
        <SettingsFeedback error={profileError} message={message}/>
        <Button type="submit" loading={profilePending}><Save size={16}/>ذخیره نام</Button>
      </form>
    </section>
    <section className="hs-panel space-y-5">
      <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
        <KeyRound className="size-12 rounded-xl bg-emerald-50 p-3 text-emerald-700"/>
        <div><h2 className="text-lg font-bold">تغییر رمز عبور</h2><p className="mt-1 text-xs text-slate-500">رمز جدید باید دست‌کم ۸ کاراکتر باشد.</p></div>
      </div>
      <form className="space-y-4" onSubmit={changePassword} onChange={() => {setPasswordMessage(""); setPasswordError("");}}>
        <label className="block">رمز فعلی<Input name="currentPassword" dir="ltr" type="password" required autoComplete="current-password" className="mt-2"/></label>
        <label className="block">رمز جدید<Input name="newPassword" dir="ltr" type="password" required minLength={8} autoComplete="new-password" className="mt-2"/></label>
        <label className="block">تکرار رمز جدید<Input name="confirmation" dir="ltr" type="password" required minLength={8} autoComplete="new-password" className="mt-2"/></label>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-50 p-3"><input name="revokeOtherSessions" type="checkbox" className="size-4 accent-emerald-700" defaultChecked/>از تمام نشست‌های دیگر خارج شوم</label>
        <SettingsFeedback error={passwordError} message={passwordMessage}/>
        <Button type="submit" loading={passwordPending}>تغییر رمز عبور</Button>
      </form>
    </section>
  </div>;
}
