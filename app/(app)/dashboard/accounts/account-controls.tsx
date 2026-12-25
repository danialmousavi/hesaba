"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, FolderTree, ListTree, Pencil, Plus, Power, Search } from "lucide-react";
import { Badge, Button } from "@/components/ui/primitives";
import { AccountForm, digits, labels, type Action, type Account } from "./account-form";

function normalize(value: string) {
  return digits(value).replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c]/g,"").toLowerCase();
}

export function AccountControls({ accounts, organization, admin }: {
  accounts: Account[]; organization: string; admin: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const children = new Map<string | null, Account[]>();
  const byId = new Map(accounts.map(a => [a.id,a]));
  for (const a of accounts) {
    const group = children.get(a.parentId) ?? [];
    group.push(a);
    children.set(a.parentId, group);
  }
  const term = normalize(query);
  const filtering = Boolean(term || type || status);
  const results = accounts.filter(a => (!type || a.type === type) && (!status || a.isActive === (status === "active"))
    && (a.code.includes(term) || normalize(a.name).includes(term)));
  const active = accounts.filter(a => a.isActive).length;
  const branches = accounts.filter(a => children.has(a.id));
  const allClosed = branches.every(a => collapsed.has(a.id));
  function reset() { setType(""); setStatus(""); setQuery(""); }
  function toggle(id: string) {
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id); else next.add(id);
    setCollapsed(next);
  }
  function row(a: Account, depth: number) {
    const nested = children.get(a.id);
    const branch = !filtering && !!nested;
    const expanded = branch && !collapsed.has(a.id);
    const parent = filtering && a.parentId ? byId.get(a.parentId) : null;
    const change = a.isActive ? "غیرفعال‌کردن" : "فعال‌کردن";
    return <li key={a.id}>
      <div className="flex items-center gap-4 border-t border-slate-100 px-5 py-3 hover:bg-slate-50">
        <div className="flex min-w-0 flex-1 items-center gap-2" style={{paddingInlineStart: Math.min(depth,8)*22}}>
          {branch ? <button type="button" className="rounded-lg bg-emerald-50 p-1.5 text-emerald-800 hover:bg-emerald-100" aria-label={"زیرحساب‌های " + a.name} aria-expanded={expanded} onClick={() => toggle(a.id)}>
            <ChevronDown size={16} className={expanded ? "" : "rotate-90"} />
          </button> : <span className="w-7 text-center text-slate-400">•</span>}
          <bdi dir="ltr" className="break-all rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700">{a.code}</bdi>
          <div className="min-w-0 break-words"><span className="font-semibold">{a.name}</span>
            {parent && <p className="mt-1 text-xs text-slate-500">زیرمجموعهٔ {parent.code} · {parent.name}</p>}
          </div>
        </div>
        <span className="w-20 text-slate-600">{labels[a.type]}</span>
        <span className="w-20"><Badge tone={a.isActive ? "success" : "neutral"}>{a.isActive ? "فعال" : "غیرفعال"}</Badge></span>
        {admin && <div className="flex w-64 items-center justify-end gap-1">
          {a.isActive && <Button variant="ghost" className="px-2 text-emerald-800" onClick={() => setAction({mode:"create", parent:a})}><Plus size={16}/>زیرحساب</Button>}
          <Button variant="ghost" className="px-2" onClick={() => setAction({mode:"edit", account:a})}><Pencil size={15}/>ویرایش</Button>
          <Button variant="ghost" title={change} aria-label={change+" حساب "+a.name} className="px-3" onClick={() => setAction({mode:"toggle", account:a})}><Power size={17} className={a.isActive ? "text-rose-600" : "text-emerald-700"}/></Button>
        </div>}
      </div>
      {expanded && <ul>{nested?.map(child => row(child,depth+1))}</ul>}
    </li>;
  }
  return <section className="space-y-5 text-sm">
    <header className="flex items-center justify-between">
      <div><p className="text-slate-500">حسابداری · {organization}</p>
        <h1 className="mt-2 text-2xl font-bold">کدینگ حساب‌ها</h1></div>
      {admin ? <Button onClick={() => setAction({mode:"create"})}><Plus size={18}/>ایجاد حساب</Button> : <Badge>فقط مشاهده</Badge>}
    </header>
    <div className="grid grid-cols-3 gap-4">
      {[["همهٔ حساب‌ها",accounts.length,""],["فعال",active,"active"],["غیرفعال",accounts.length-active,"inactive"]].map(([label,count,key]) =>
        <button key={key} type="button" aria-pressed={status===key} onClick={() => setStatus(String(key))}
          className="hs-panel flex items-center justify-between p-5 hover:border-emerald-400 aria-pressed:ring-2 aria-pressed:ring-emerald-600">
          <span className="flex items-center gap-2"><span className={"size-2 rounded-full "+(key==="active"?"bg-emerald-500":key?"bg-slate-400":"bg-blue-500")}/>{label}</span>
          <strong className="text-xl">{count.toLocaleString("fa-IR")}</strong>
        </button>)}
    </div>
    {message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-800">{message}</p>}
    <div className="hs-panel">
      <div className="flex items-center gap-3 p-5">
        <label className="relative flex-1"><Search className="absolute right-3 top-3 text-slate-400" size={19}/>
          <input className="hs-field pr-10" aria-label="جست‌وجوی حساب" placeholder="جست‌وجو با کد یا نام حساب" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <div className="w-48"><select aria-label="نوع حساب" className="hs-field" value={type} onChange={event => setType(event.target.value)}>
          <option value="">همهٔ انواع حساب</option>
          {Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select></div>
        <Button variant="outline" disabled={!filtering} onClick={reset}>پاک کردن فیلترها</Button>
      </div>
      <div className="flex min-h-14 items-center justify-between bg-slate-50 px-5">
        <h2 className="flex items-center gap-2 font-bold"><FolderTree size={18}/>{filtering ? "نتایج جست‌وجو" : "درخت حساب‌ها"} · {results.length.toLocaleString("fa-IR")}</h2>
        {!filtering && !!branches.length && <Button variant="ghost" onClick={() => setCollapsed(allClosed ? new Set() : new Set(branches.map(a => a.id)))}>
          <ListTree size={16}/>{allClosed ? "باز کردن همه" : "بستن همه"}
        </Button>}
      </div>
      {results.length ? <ul>{(filtering ? results : children.get(null))?.map(a => row(a,0))}</ul> :
        <p className="p-12 text-center text-slate-500">{accounts.length ? "حسابی با این مشخصات پیدا نشد." : "هنوز حسابی ایجاد نشده است."}</p>}
    </div>
    {admin && action && <AccountForm action={action} accounts={accounts} close={() => setAction(null)} saved={text => {
      if (action.mode === "create") { reset(); setCollapsed(new Set()); }
      setMessage(text); setAction(null); router.refresh();
    }} />}
  </section>;
}
