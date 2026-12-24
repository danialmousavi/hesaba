import type { ComponentProps, ReactNode } from "react";

type Tone = "neutral" | "success" | "danger" | "warning" | "ai";
type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "outline" | "ghost" | "danger" | "ai";
  loading?: boolean;
};

export function Button({ variant = "primary", loading, disabled, className = "", children, type = "button", ...props }: ButtonProps) {
  return (
    <button {...props} type={type} className={`hs-button ${className}`} data-variant={variant}
      disabled={loading || disabled} aria-busy={loading || undefined}>
      {loading && <span aria-hidden className="size-4 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin" />}
      {children}
    </button>
  );
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input {...props} className={`hs-field ${className}`} />;
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select {...props} className={`hs-field ${className}`} />;
}

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span data-tone={tone} className="hs-tone inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium">{children}</span>;
}

export function Skeleton({ className = "h-5 w-full" }: { className?: string }) {
  return <div aria-hidden className={`rounded-lg bg-slate-200 motion-safe:animate-pulse ${className}`} />;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="space-y-3 rounded-xl border border-dashed border-slate-300 bg-canvas p-6 text-center">
    <p className="text-sm font-semibold text-ink">{title}</p>
    {description && <p className="text-sm leading-7 text-slate-600">{description}</p>}
    {action}
  </div>;
}

export function StatCard({ title, value, detail, icon, tone = "neutral" }: {
  title: string; value: ReactNode; detail?: ReactNode; icon?: ReactNode; tone?: Tone;
}) {
  return <div className="hs-panel min-w-0">
    <div className="flex items-center justify-between gap-2 text-sm text-slate-600">
      {title}
      {icon && <span className="hs-tone rounded-xl p-2" data-tone={tone}>{icon}</span>}
    </div>
    <p className="mt-3 text-xl font-bold wrap-anywhere tabular-nums text-ink">{value}</p>
    {detail && <div className="mt-2 text-xs leading-6 text-slate-600">{detail}</div>}
  </div>;
}

export function DataTable<T>({ caption, columns, rows, rowKey, empty = "هنوز اطلاعاتی ثبت نشده است." }: {
  caption: string;
  columns: readonly { key: string; label: string; render: (row: T) => ReactNode }[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  empty?: string;
}) {
  if (!rows.length) return <EmptyState title={empty} />;
  return <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-surface">
    <table className="w-full text-start text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="bg-canvas text-slate-600"><tr>
        {columns.map(col => <th className="whitespace-nowrap px-4 py-3 text-start font-semibold" key={col.key} scope="col">{col.label}</th>)}
      </tr></thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map(row => <tr key={rowKey(row)} className="hover:bg-slate-50">
          {columns.map(col => <td className="px-4 py-3" key={col.key}>{col.render(row)}</td>)}
        </tr>)}
      </tbody>
    </table>
  </div>;
}
