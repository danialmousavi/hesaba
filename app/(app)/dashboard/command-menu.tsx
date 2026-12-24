"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { ArrowDownLeft, ArrowUpRight, CornerDownLeft, FilePlus2, Package, Plus, Search, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";
import { organizationFetch } from "@/lib/organization-fetch";
import { useNavigate, type Destination } from "./commands";
import { sections } from "./navigation";
import { matchesSearch } from "./search-text";

const actions = [
  { title: "فاکتور فروش جدید", href: "/dashboard/invoices", action: "create", icon: FilePlus2 },
  { title: "فاکتور خرید جدید", href: "/dashboard/purchase-invoices", action: "create", icon: FilePlus2 },
  { title: "مشتری جدید", href: "/dashboard/parties", action: "create", icon: UserRound },
  { title: "کالا یا خدمت جدید", href: "/dashboard/products", action: "create", icon: Package },
  { title: "دریافت از مشتری", href: "/dashboard/receipts", action: "create", icon: ArrowDownLeft },
  { title: "پرداخت به تأمین‌کننده", href: "/dashboard/supplier-payments", action: "create", icon: ArrowUpRight },
  { title: "ثبت درآمد", href: "/dashboard/transactions", action: "INCOME", icon: ArrowDownLeft },
  { title: "ثبت هزینه", href: "/dashboard/transactions", action: "EXPENSE", icon: ArrowUpRight },
] as const;

type Hit = { id: string; name: string; phone?: string | null; code?: string };
type Mode = "search" | "quick";
const row = "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-700 data-[selected=true]:bg-emerald-50 data-[selected=true]:text-emerald-900";
const group = "mb-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted";

function RecordResults({ query, choose }: { query: string; choose: (target: Destination) => void }) {
  const [results, setResults] = useState<{ parties: Hit[]; products: Hit[] } | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ search: query, pageSize: "5" });
      async function load(kind: "parties" | "products"): Promise<Hit[]> {
        const response = await organizationFetch(`/api/${kind}?${params}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        return (await response.json())[kind];
      }
      try {
        const [parties, products] = await Promise.all([load("parties"), load("products")]);
        if (!controller.signal.aborted) setResults({ parties, products });
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  if (error) return <p role="alert" className="p-3 text-sm text-red-700">جست‌وجوی اشخاص و کالاها انجام نشد.</p>;
  if (!results) return <p role="status" className="p-3 text-sm text-muted">جست‌وجوی اشخاص و کالاها…</p>;
  if (!results.parties.length && !results.products.length) return <p className="p-3 text-xs text-muted">شخص یا کالایی پیدا نشد.</p>;
  return <>{(["parties", "products"] as const).map(kind => {
    const Icon = kind === "parties" ? UserRound : Package;
    return <Command.Group key={kind} className={group} heading={kind === "parties" ? "اشخاص" : "کالا و خدمات"}>
      {results[kind].map(hit => <Command.Item key={hit.id} value={kind + hit.id} className={row}
        onSelect={() => choose({ href: "/dashboard/" + kind, action: "find", term: hit.code || hit.phone || hit.name })}>
        <Icon size={17} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{hit.name}</span>
        <bdi className="max-w-32 truncate text-xs text-muted">{hit.code || hit.phone}</bdi>
      </Command.Item>)}
    </Command.Group>;
  })}</>;
}

function Palette({ mode, canWrite, live, close }: { mode: Mode; canWrite: boolean; live: boolean; close: () => void }) {
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const query = input.trim();
  const remote = live && mode === "search" && query.length >= 2;
  const pages = mode === "quick" ? [] : sections.flatMap(section => section.links
    .filter(link => matchesSearch(section.title + " " + link.title + (link.href.endsWith("/parties") ? " مشتری تامین کننده" : ""), query)));
  const quick = canWrite ? actions.filter(action => matchesSearch("ثبت " + action.title, query)) : [];
  function choose(target: Destination) {
    close();
    navigate(target);
  }
  return <Command shouldFilter={false} loop label="جست‌وجو در حسابا">
    <div className="flex items-center gap-3 border-b border-slate-200 px-4">
      <Search size={20} className="text-muted" />
      <Command.Input value={input} onValueChange={setInput} maxLength={150} className="h-14 min-w-0 flex-1 text-sm outline-none"
        placeholder={mode === "quick" ? "چه چیزی ثبت می‌کنید؟" : live ? "صفحه، عملیات، شخص یا کالا…" : "صفحه یا عملیات…"} />
      <Dialog.Close aria-label="بستن" className="rounded-lg p-2 hover:bg-slate-100"><X size={18} /></Dialog.Close>
    </div>
    <Command.List className="max-h-[55dvh] overflow-y-auto overscroll-contain p-2">
      {quick.length > 0 && <Command.Group heading="ثبت سریع" className={group}>
        {quick.map(item => <Command.Item key={item.title} value={item.title} className={row} onSelect={() => choose(item)}>
          <item.icon size={18} className="text-emerald-700" />{item.title}
        </Command.Item>)}
      </Command.Group>}
      {remote && <RecordResults key={query} query={query} choose={choose} />}
      {pages.length > 0 && <Command.Group heading="صفحه‌ها" className={group}>
        {pages.map(page => <Command.Item key={page.href} value={page.href} onSelect={() => choose(page)} className={row}>
          <page.icon size={18} />{page.title}
        </Command.Item>)}
      </Command.Group>}
      {!remote && !pages.length && !quick.length && <p className="p-5 text-center text-sm text-muted">
        {live && mode === "search" ? "برای جست‌وجوی شخص یا کالا حداقل دو نویسه بنویسید." : "نتیجه‌ای پیدا نشد."}
      </p>}
    </Command.List>
    <div className="flex items-center gap-2 border-t border-slate-100 bg-canvas px-4 py-3 text-xs text-muted">
      <CornerDownLeft size={14} /> انتخاب با Enter <span className="ms-auto">بستن با Esc</span>
    </div>
  </Command>;
}

export function CommandMenu({ canWrite, live }: { canWrite: boolean; live: boolean }) {
  const opener = useRef<HTMLElement | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  function open(next: Mode) {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setMode(next);
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || (event.code !== "KeyK" && event.key.toLowerCase() !== "k") || event.altKey || event.repeat) return;
      if (!mode && document.querySelector('[aria-modal="true"], [role="dialog"]')) return;
      event.preventDefault();
      if (mode) setMode(null);
      else open("search");
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [mode]);
  return <Dialog.Root open={mode !== null} onOpenChange={open => { if (!open) setMode(null); }}>
    <Button variant="outline" aria-label="جست‌وجوی سراسری" aria-keyshortcuts="Control+k Meta+k" className="shrink-0 px-3" onClick={() => open("search")}>
      <Search size={18} /><kbd dir="ltr" className="hidden text-xs text-muted xl:inline">Ctrl K</kbd>
    </Button>
    {canWrite && <Button aria-label="ثبت سریع" className="shrink-0 px-3" onClick={() => open("quick")}>
      <Plus size={18} /><span className="hidden sm:inline">ثبت سریع</span>
    </Button>}
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[60] bg-slate-950/45" />
      <Dialog.Content onCloseAutoFocus={event => {
        event.preventDefault();
        opener.current?.focus({ preventScroll: true });
      }} dir="rtl" aria-describedby={undefined} className="fixed top-[10dvh] left-1/2 z-[61] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl bg-white text-ink shadow-2xl">
        <Dialog.Title className="sr-only">{mode === "quick" ? "ثبت سریع" : "جست‌وجوی سراسری"}</Dialog.Title>
        {mode && <Palette mode={mode} canWrite={canWrite} live={live} close={() => { opener.current = null; setMode(null); }} />}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
