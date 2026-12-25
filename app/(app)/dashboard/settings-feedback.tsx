import { CircleAlert, CircleCheck } from "lucide-react";

export function SettingsFeedback({ error, message }: { error: string; message?: string }) {
  if (!error && !message) return null;
  const Icon = error ? CircleAlert : CircleCheck;
  return <p role={error ? "alert" : "status"} className={"flex items-center gap-2 rounded-xl p-3 text-sm leading-6 " +
    (error ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800")}>
    <Icon size={18} aria-hidden className="shrink-0" />{error || message}
  </p>;
}
