import { ProfileSettings } from "./profile-settings";

export const instant = false;

export default function ProfilePage() {
  return <section className="space-y-5 text-sm">
    <header><p className="text-slate-500">حساب کاربری</p><h1 className="mt-2 text-2xl font-bold">پروفایل و امنیت</h1></header>
    <ProfileSettings />
  </section>;
}
