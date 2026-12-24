import { Input } from "@/components/ui/primitives";
import { Boxes, ShoppingBag } from "lucide-react";

export type Party = {
  id: string; name: string; isCustomer: boolean; isSupplier: boolean; isActive: boolean;
  phone: string | null; email: string | null; address: string | null;
};

export function partyPayload(data: FormData) {
  const isCustomer = data.has("isCustomer");
  const isSupplier = data.has("isSupplier");
  if (!isCustomer && !isSupplier) return "حداقل یک نقش برای شخص انتخاب کنید.";
  return {
    name: data.get("name"), isCustomer, isSupplier,
    phone: data.get("phone"), email: data.get("email"), address: data.get("address"),
  };
}

export function PartyFields({ party }: { party?: Party }) {
  return <>
    <label className="block font-medium">نام شخص یا شرکت
      <Input id="parties-name" className="mt-2" name="name" required maxLength={150} defaultValue={party?.name} placeholder="مثلاً سارا احمدی" />
    </label>
    <fieldset>
      <legend className="font-medium">نقش شخص</legend>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <label className="flex cursor-pointer flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-3 has-checked:border-brand has-checked:bg-emerald-50 has-checked:text-emerald-900">
          <ShoppingBag size={18} />مشتری
          <input type="checkbox" name="isCustomer" className="ms-auto size-4 accent-emerald-700" defaultChecked={party?.isCustomer ?? true} />
        </label>
        <label className="flex cursor-pointer flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-3 has-checked:border-violet-500 has-checked:bg-violet-50 has-checked:text-violet-900">
          <Boxes size={18} />تأمین‌کننده
          <input type="checkbox" name="isSupplier" className="ms-auto size-4 accent-violet-700" defaultChecked={party?.isSupplier ?? false} />
        </label>
      </div>
      <p className="mt-2 text-xs text-muted">می‌توانید هر دو نقش را انتخاب کنید.</p>
    </fieldset>
    <div className="space-y-4 border-t border-slate-200 pt-4">
      <h3 className="font-semibold">اطلاعات تماس <span className="font-normal text-muted">(اختیاری)</span></h3>
      <label className="block">شماره تماس
        <Input className="mt-2" name="phone" type="tel" dir="ltr" maxLength={40} defaultValue={party?.phone ?? ""} />
      </label>
      <label className="block">ایمیل
        <Input className="mt-2" name="email" type="email" dir="ltr" defaultValue={party?.email ?? ""} />
      </label>
      <label className="block">نشانی
        <textarea name="address" className="hs-field mt-2" rows={3} maxLength={1000} defaultValue={party?.address ?? ""} />
      </label>
    </div>
  </>;
}
