import { AuthFrame } from "@/components/auth-frame";
import Link from "next/link";
import { activeOrganizationTestEnabled } from "@/lib/active-organization";
import { OrganizationPicker } from "../organization-picker";
import { connection } from "next/server";

export const instant = false;

export default async function SelectOrganizationPage() {
  await connection();
  return <AuthFrame title="انتخاب سازمان" description="سازمان فعال این نشست مشخص نیست یا دسترسی آن تغییر کرده است.">
    <div className="mt-6">
      {activeOrganizationTestEnabled() ? <OrganizationPicker standalone /> : <p className="text-sm text-slate-600">انتخاب سازمان در حال آماده‌سازی است.</p>}
    </div>
    <Link href="/sign-in" className="mt-6 inline-block text-sm font-semibold text-emerald-800 underline">بازگشت به ورود</Link>
  </AuthFrame>;
}
