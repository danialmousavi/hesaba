import { ChartNoAxesCombined } from "lucide-react";

export function ReportHeading({ organization,title,description }: { organization:string; title:string; description:string }) {
  return <header className="flex items-start gap-3">
    <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-900"><ChartNoAxesCombined/></span>
    <div className="min-w-0">
      <p className="mb-1 truncate text-xs text-slate-600">{organization} · گزارش‌ها</p>
      <h1 className="font-modam text-2xl font-bold">{title}</h1>
      <p className="mt-1 text-sm leading-7 text-slate-600">{description}</p>
    </div>
  </header>;
}
