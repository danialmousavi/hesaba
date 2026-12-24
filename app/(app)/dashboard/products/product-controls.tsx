import { useState } from "react";
import { Input, Select } from "@/components/ui/primitives";
import { MoneyInput } from "@/components/ui/fields";
import { validPrice, type Product } from "./product-types";

export function productPayload(data: FormData) {
  const salePrice = String(data.get("salePrice") ?? "");
  const purchasePrice = String(data.get("purchasePrice") ?? "");
  if (!validPrice(salePrice) || (purchasePrice && !validPrice(purchasePrice))) {
    return "قیمت‌ها باید عدد صحیح نامنفی و حداکثر ۲۰ رقمی باشند.";
  }
  return {
    name: data.get("name"), code: data.get("code"), type: data.get("type"), unit: data.get("unit"),
    salePrice, purchasePrice: purchasePrice || null, description: data.get("description"),
  };
}

export function ProductFields({ product }: { product?: Product }) {
  const [sale, setSale] = useState(product?.salePrice ?? "");
  const [purchase, setPurchase] = useState(product?.purchasePrice ?? "");
  return <>
    <label className="block font-medium">نام کالا یا خدمت
      <Input id="products-name" className="mt-2" name="name" required maxLength={150} defaultValue={product?.name} />
    </label>
    <div className="grid grid-cols-2 gap-3">
      <label>نوع
        <Select className="mt-2" name="type" defaultValue={product?.type ?? "GOODS"}>
          <option value="GOODS">کالا</option><option value="SERVICE">خدمت</option>
        </Select>
      </label>
      <label>واحد
        <Input className="mt-2" name="unit" required maxLength={50} placeholder="عدد، ساعت…" defaultValue={product?.unit} />
      </label>
    </div>
    <label className="block">کد یکتا
      <Input className="mt-2" name="code" dir="auto" required maxLength={50} defaultValue={product?.code} placeholder="مثلاً P-100" />
    </label>
    <div className="space-y-4 border-t border-slate-200 pt-4">
      <div className="space-y-2">
        <label htmlFor="sale-price" className="font-medium">قیمت فروش</label>
        <MoneyInput id="sale-price" name="salePrice" value={sale} onChange={setSale} unit="ریال" required placeholder="۰" />
      </div>
      <div className="space-y-2">
        <label htmlFor="purchase-price">قیمت خرید <span className="text-muted">(اختیاری)</span></label>
        <MoneyInput id="purchase-price" name="purchasePrice" value={purchase} onChange={setPurchase} unit="ریال" />
      </div>
      <p className="text-xs leading-6 text-slate-600">قیمت را به ریال و بدون اعشار وارد کنید. صفر هم پذیرفته می‌شود.</p>
    </div>
    <label className="block">توضیحات <span className="text-muted">(اختیاری)</span>
      <textarea className="hs-field mt-2" name="description" rows={3} maxLength={1000} defaultValue={product?.description ?? ""} />
    </label>
  </>;
}
