import type { ReactNode } from "react";
import { ChartNoAxesColumnIncreasing, Check, Sparkles, TrendingUp } from "lucide-react";

function Brand() {
  return <div className="flex items-center gap-3">
    <span className="grid size-10 place-items-center rounded-xl bg-emerald-300 text-emerald-950">
      <ChartNoAxesColumnIncreasing size={26} strokeWidth={3} />
    </span>
    <span className="font-modam text-3xl font-bold">حسابا</span>
  </div>;
}

function Illustration() {
  return <aside aria-hidden className="relative hidden flex-col justify-between overflow-hidden bg-[#102b30] p-10 text-white lg:flex xl:p-14">
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,#166550,transparent_70%)]" />
    <div className="relative"><Brand /></div>
    <div className="relative mx-auto w-full max-w-sm py-12">
      <div className="absolute inset-0 rounded-full border border-white/10 outline-1 outline-offset-32 outline-white/5" />
      <div className="relative rounded-3xl border border-white/20 bg-white/10 p-6 shadow-2xl backdrop-blur-md">
        <div className="flex items-center justify-between text-sm font-medium">
          روند درآمد و هزینه <TrendingUp className="text-emerald-300" />
        </div>
        <div dir="ltr" className="mt-8 flex h-36 items-end justify-around gap-3 border-b border-white/20">
          {[32, 54, 43, 69, 61, 88, 98].map((height, i) =>
            <div className="flex h-full flex-1 items-end gap-1" key={height}>
              <span className="w-1/2 rounded-t-md bg-emerald-300" style={{ height: height + "%" }} />
              <span className="w-1/2 rounded-t-md bg-white/30" style={{ height: (i % 3 + 2) * 9 + "%" }} />
            </div>)}
        </div>
        <div className="mt-4 flex gap-4 text-xs text-emerald-50"><span>درآمد</span><span>هزینه</span></div>
      </div>
      <div className="absolute bottom-6 left-[-16px] flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm text-violet-950 shadow-xl">
        <Sparkles size={20} className="text-ai" />خلاصه عملکرد سال را بگو
      </div>
    </div>
    <div className="relative">
      <p className="font-modam text-2xl font-bold">از ثبت فاکتور تا گزارش سود و زیان</p>
      <p className="mt-3 text-sm leading-7 text-emerald-100">از دستیار حسابا دربارهٔ عملکرد مالی کسب‌وکارتان بپرسید.</p>
    </div>
  </aside>;
}

export function AuthFrame({ title, description, step, children }: {
  title: string; description: string; step?: 1 | 2; children: ReactNode;
}) {
  return <main dir="rtl" className="grid min-h-dvh bg-canvas text-ink lg:grid-cols-[1.1fr_1fr]">
    <div className="flex flex-col justify-center px-5 py-8 sm:px-10">
      <section className="mx-auto w-full max-w-md">
        <div className="mb-9 text-emerald-950 lg:hidden"><Brand /></div>
        {step && <ol className="mb-7 flex items-center gap-3 text-xs" aria-label="مراحل شروع">
          {["ساخت حساب", "ساخت سازمان"].map((item, index) => <li key={item}
            aria-current={step === index + 1 ? "step" : undefined}
            className={`flex items-center gap-2 ${index ? "flex-1 before:h-px before:flex-1 before:bg-slate-300" : ""} ${index < step ? "text-emerald-800" : "text-slate-500"}`}>
            <span className={`grid size-7 place-items-center rounded-full ${index < step ? "bg-emerald-700 text-white" : "bg-slate-200"}`}>
              {step > index + 1 ? <Check size={16} /> : (index + 1).toLocaleString("fa-IR")}
            </span>{item}
          </li>)}
        </ol>}
        <h1 className="font-modam text-3xl font-bold">{title}</h1>
        <p className="mt-3 text-sm leading-7 text-slate-600">{description}</p>
        {children}
      </section>
    </div>
    <Illustration />
  </main>;
}
