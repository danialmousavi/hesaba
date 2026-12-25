import { Building2, ShieldCheck } from "lucide-react";
import { readOrganizationPage } from "@/lib/organization-page";
import { activeOrganizationTestEnabled } from "@/lib/active-organization";
import { Badge } from "@/components/ui/primitives";
import { MembersManager } from "./members-manager";
import { OrganizationForm } from "./organization-form";

export const instant = false;

const roles = { ADMIN: "مدیر", ACCOUNTANT: "حسابدار", VIEWER: "مشاهده‌گر" } as const;

export default async function OrganizationPage() {
  const { member } = await readOrganizationPage(async () => null);
  const { organization, role } = member;
  const admin = role === "ADMIN";
  return <section className="space-y-5 text-sm">
    <header><p className="text-slate-500">تنظیمات فضای کاری</p><h1 className="mt-2 text-2xl font-bold">سازمان من</h1></header>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      <section className="hs-panel space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <Building2 className="size-12 shrink-0 rounded-xl bg-emerald-50 p-3 text-emerald-700"/>
          <div><h2 className="text-lg font-bold">اطلاعات کسب‌وکار</h2>
            <p className="mt-1 text-slate-500">{admin ? "تغییر نام سازمان، شناسهٔ آن را تغییر نمی‌دهد." : "ویرایش مشخصات در اختیار مدیر سازمان است."}</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
          <div><dt className="text-xs text-slate-500">شناسه سازمان</dt><dd className="mt-2 break-all text-right" dir="ltr">{organization.slug}</dd></div>
          <div><dt className="text-xs text-slate-500">تاریخ ایجاد</dt><dd className="mt-2">{new Intl.DateTimeFormat("fa-IR",{dateStyle:"long",timeZone:"Asia/Tehran"}).format(organization.createdAt)}</dd></div>
        </dl>
        {admin ? <OrganizationForm key={organization.id} id={organization.id} name={organization.name}/> :
          <p>نام سازمان · <strong>{organization.name}</strong></p>}
      </section>
      <section className="hs-panel space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="text-emerald-700"/>سطح دسترسی</h2>
        {([["ADMIN","مدیریت تنظیمات و عملیات مالی"],["ACCOUNTANT","ثبت عملیات مالی و تهیهٔ گزارش"],["VIEWER","مشاهدهٔ اطلاعات و گزارش‌ها"]] as const).map(([key,text]) =>
          <div key={key} className={role === key ? "rounded-xl bg-emerald-50 p-3 text-emerald-900" : "px-3"}>
            <div className="flex items-center justify-between"><strong>{roles[key]}</strong>{role === key && <Badge tone="success">نقش شما</Badge>}</div>
            <p className="mt-1 text-xs leading-6 text-slate-600">{text}</p>
          </div>)}
      </section>
    </div>
    {activeOrganizationTestEnabled() && admin && <MembersManager key={organization.id} currentUserId={member.userId}/>}
  </section>;
}
