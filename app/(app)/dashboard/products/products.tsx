"use client";

import { Box, Wrench } from "lucide-react";
import { Directory } from "../directory";
import { ProductFields, productPayload } from "./product-controls";
import type { Product } from "./product-types";

function price(value: string | null) {
  return value === null ? "—" : <bdi className="tabular-nums">{BigInt(value).toLocaleString("fa-IR")}</bdi>;
}

export function Products({ organization, canCreate }: { organization: string; canCreate: boolean }) {
  return <Directory<Product> resource="products" organization={organization} canWrite={canCreate}
    title="کالا و خدمات" singular="کالا یا خدمت" placeholder="نام یا کد کالا و خدمت"
    choices={[["all", "همه انواع"], ["goods", "کالا"], ["service", "خدمت"]]}
    payload={productPayload} fields={product => <ProductFields product={product} />}
    columns={[
      { label: "نام و کد", render: product => <div className="min-w-0">
        <strong>{product.name}</strong>
        <p className="mt-1 text-xs text-muted"><bdi>{product.code}</bdi></p>
        {product.description && <details className="mt-1 text-xs leading-6 text-slate-600">
          <summary className="cursor-pointer text-emerald-800">توضیحات</summary>{product.description}
        </details>}
      </div> },
      { label: "نوع و واحد", render: product => <span className="flex items-center gap-1.5">
        {product.type === "GOODS" ? <><Box size={16} className="shrink-0 text-muted" />کالا</> :
          <><Wrench size={16} className="shrink-0 text-muted" />خدمت</>} · {product.unit}
      </span> },
      { label: "فروش (ریال)", render: product => <strong className="text-emerald-800">{price(product.salePrice)}</strong> },
      { label: "خرید (ریال)", render: product => price(product.purchasePrice) },
    ]} />;
}
