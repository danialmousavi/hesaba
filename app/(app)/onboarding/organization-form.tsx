"use client";

import { useActionState, useState } from "react";
import { ArrowLeft, Building2, RefreshCw } from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";
import { createInitialOrganization } from "./actions";

export function OrganizationForm() {
  const [state, formAction, isPending] = useActionState(createInitialOrganization, { error: null });
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");

  function suggest() {
    const prefix = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-|-$/g, "");
    const suffix = crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
    setSlug((prefix || "hesaba") + "-" + suffix);
  }

  return <form action={formAction} className="mt-7 space-y-5" aria-busy={isPending}>
    <div>
      <label htmlFor="name" className="text-sm font-medium">نام سازمان یا کسب‌وکار</label>
      <div className="relative mt-2">
        <Building2 size={18} className="absolute top-3.5 right-4 text-muted" />
        <Input id="name" name="name" value={name} onChange={event => setName(event.target.value)}
          autoComplete="organization" placeholder="مثلاً فروشگاه آفتاب" required minLength={2} maxLength={100}
          className="h-12 pr-11" />
      </div>
    </div>
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="slug" className="text-sm font-medium">شناسهٔ یکتا</label>
        <Button variant="ghost" className="min-h-9 px-2 text-xs text-emerald-800" disabled={isPending} onClick={suggest}>
          <RefreshCw size={14} />پیشنهاد شناسه
        </Button>
      </div>
      <Input id="slug" name="slug" value={slug} onChange={event => setSlug(event.target.value.toLowerCase())}
        autoComplete="off" placeholder="aftab-shop" dir="ltr" className="mt-1 h-12" required
        minLength={3} maxLength={63} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" aria-describedby="slug-hint" />
      <p className="mt-2 text-xs leading-6 text-slate-600" id="slug-hint">
        از ۳ تا ۶۳ حرف انگلیسی کوچک، عدد یا خط تیره بین کلمات استفاده کنید. یکتا بودن شناسه هنگام ثبت بررسی می‌شود.
      </p>
    </div>
    {state.error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
    <Button className="h-12 w-full" type="submit" loading={isPending}>
      {isPending ? "در حال ساخت سازمان…" : "ساخت سازمان و ورود به داشبورد"}{!isPending && <ArrowLeft size={17} />}
    </Button>
  </form>;
}
