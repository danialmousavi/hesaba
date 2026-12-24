"use client";

import { ChevronLeft, ChevronRight, Pencil, Plus, Power, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { organizationFetch } from "@/lib/organization-fetch";
import { Badge, Button, EmptyState, Input, Select, Skeleton } from "@/components/ui/primitives";
import { Drawer, Modal } from "@/components/ui/overlays";
import { focusTarget, useWorkspaceCommand } from "./commands";

type Entry = { id: string; name: string; isActive: boolean };
type Result<T> = { counts?: Record<string, number>; rows: T[]; total: number; page: number; pageSize: number };
type DirectoryProps<T> = {
  resource: "parties" | "products";
  organization: string;
  canWrite: boolean;
  title: string;
  singular: string;
  placeholder: string;
  choices: [string, string][];
  columns: { label: string; render: (item: T) => ReactNode }[];
  fields: (item?: T) => ReactNode;
  payload: (data: FormData) => Record<string, unknown> | string;
};

const defaults = { search: "", choice: "all", status: "all", page: 1 };

function useDirectory<T>(resource: string, query: string) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: Result<T>; error?: string }>();
  const key = query + ":" + revision;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await organizationFetch(`/api/${resource}?${query}`, { cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "دریافت فهرست انجام نشد.");
        if (!controller.signal.aborted) setResult({ key, data: {
          counts: body.counts, rows: body[resource], total: body.total, page: body.page, pageSize: body.pageSize,
        } });
      } catch (reason) {
        if (!controller.signal.aborted) setResult({ key, error: reason instanceof Error ? reason.message : "ارتباط با سرور برقرار نشد." });
      }
    }
    void load();
    return () => controller.abort();
  }, [key, resource, query]);
  return { counts: result?.data?.counts, current: result?.key === key ? result : null, reload: () => setRevision(value => value + 1) };
}

export function useDirectoryEditor<T extends Entry>({ resource, organization, canWrite, singular, fields, payload }:
  Pick<DirectoryProps<T>, "resource" | "organization" | "canWrite" | "singular" | "fields" | "payload">) {
  const [filters, setFilters] = useState(defaults);
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState<{ kind: "edit"; item?: T } | { kind: "status"; item: T } | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const dirty = useRef(false);
  const query = new URLSearchParams({
    ...(resource === "parties" ? { counts: "1" } : {}),
    search: filters.search, status: filters.status, page: String(filters.page),
    [resource === "parties" ? "role" : "type"]: filters.choice,
  }).toString();
  const { current, reload, counts } = useDirectory<T>(resource, query);
  const data = current?.data;
  const filtered = !!search || filters.choice !== "all" || filters.status !== "all";
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters(previous => previous.search === search.trim() ? previous : { ...previous, search: search.trim(), page: 1 });
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  function reset(term = "") {
    setSearch(term);
    setFilters({ ...defaults, search: term });
  }

  function show(next: NonNullable<typeof panel>) {
    dirty.current = false;
    setError("");
    setPanel(next);
  }

  function close() {
    if (pending || (dirty.current && !window.confirm("تغییرات ذخیره‌نشده کنار گذاشته شود؟"))) return;
    setPanel(null);
  }

  useWorkspaceCommand("/dashboard/" + resource, ({ action, term }) => {
    if (action === "find" && term) {
      reset(term);
      focusTarget(resource + "-search");
    } else if (action === "create" && canWrite) show({ kind: "edit" });
  });

  async function save(values: Record<string, unknown>) {
    if (!canWrite || !panel || pending) return;
    const item = panel.item;
    setError("");
    setPending(true);
    try {
      const url = "/api/" + resource + (item ? "/" + encodeURIComponent(item.id) : "");
      const response = await organizationFetch(url, {
        method: item ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(values),
      });
      const body = await response.json();
      if (!response.ok) { setError(body.error || "ذخیره اطلاعات انجام نشد."); return; }
      const saved = resource === "parties" ? body.party : body.product;
      toast.success(`«${saved.name}» با موفقیت ${item ? "به‌روزرسانی" : "ثبت"} شد.`);
      setPanel(null);
      if (!item) reset();
      else if (filtered) setFilters({ ...filters, page: 1 });
      reload();
    } catch { setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = payload(new FormData(event.currentTarget));
    if (typeof values === "string") setError(values);
    else void save(values);
  }

  const alert = error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>;
  const cancel = <Button variant="outline" disabled={pending} onClick={close}>انصراف</Button>;
  const pagination = <>{data && (pages > 1 || data.page > 1) && <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" disabled={data.page <= 1} onClick={() => setFilters({ ...filters, page: data.page - 1 })}><ChevronRight size={16} />قبلی</Button>
        <span className="text-xs">صفحه {data.page.toLocaleString("fa-IR")} از {pages.toLocaleString("fa-IR")}</span>
        <Button variant="outline" disabled={data.page >= pages} onClick={() => setFilters({ ...filters, page: data.page + 1 })}>بعدی<ChevronLeft size={16} /></Button>
      </div>}</>;
  const panels = <>
    {panel?.kind === "edit" && <Drawer open onOpenChange={open => { if (!open) close(); }} initialFocusId={resource + "-name"}
      title={(panel.item ? "ویرایش " : "ثبت ") + singular} description={organization}>
      <form onSubmit={submit} onChange={() => { dirty.current = true; setError(""); }}>
        <fieldset className="min-w-0 space-y-5 text-sm" disabled={pending}>{fields(panel.item)}</fieldset>
        <div className="sticky bottom-0 mt-5 space-y-3 border-t border-slate-200 bg-white py-4">
          {alert}
          <div className="flex gap-2"><Button className="flex-1" type="submit" loading={pending}>{panel.item ? "ذخیره تغییرات" : "ثبت " + singular}</Button>{cancel}</div>
        </div>
      </form>
    </Drawer>}
    {panel?.kind === "status" && <Modal open onOpenChange={open => { if (!open) close(); }}
      title={(panel.item.isActive ? "غیرفعال کردن " : "فعال کردن ") + singular}
      description={`«${panel.item.name}» ${panel.item.isActive ? "غیرفعال" : "فعال"} شود؟`}>
      {alert}
      <div className="mt-3 flex justify-end gap-2">{cancel}
        <Button variant={panel.item.isActive ? "danger" : "primary"} loading={pending} onClick={() => save({ isActive: !panel.item.isActive })}>تأیید</Button>
      </div>
    </Modal>}
  </>;
  return { current, reload, counts, data, filtered, filters, setFilters, search, setSearch, reset, show, panels, pagination };
}

export function Directory<T extends Entry>(props: DirectoryProps<T>) {
  const { resource, organization, canWrite, title, singular, placeholder, choices, columns } = props;
  const { current, reload, data, filtered, filters, setFilters, search, setSearch, reset, show, panels, pagination } = useDirectoryEditor(props);

  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-emerald-800 wrap-anywhere">{organization}</p>
        <h1 className="mt-1 font-modam text-2xl font-bold sm:text-3xl">{title}</h1>
      </div>
      {canWrite && <Button id={resource + "-create"} onClick={() => show({ kind: "edit" })}><Plus size={18} />ثبت {singular} جدید</Button>}
    </div>

    <div className="hs-panel min-w-0 space-y-4">
      <div className="grid grid-cols-2 items-center gap-3 md:grid-cols-[minmax(0,1fr)_10rem_10rem]">
        <div className="relative col-span-2 md:col-span-1">
          <Search size={18} className="absolute top-3 right-3 text-muted" />
          <Input id={resource + "-search"} aria-label={"جست‌وجو در " + title} className="px-10" value={search}
            onChange={event => setSearch(event.target.value)} maxLength={150} placeholder={placeholder} />
          {search && <button aria-label="پاک کردن جست‌وجو" className="absolute top-1 left-1 cursor-pointer p-2" onClick={() => setSearch("")}><X size={17} /></button>}
        </div>
        <Select aria-label={resource === "parties" ? "نقش" : "نوع"} value={filters.choice}
          onChange={event => setFilters({ ...filters, choice: event.target.value, page: 1 })}>
          {choices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select aria-label="وضعیت" value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value, page: 1 })}>
          <option value="all">همه وضعیت‌ها</option><option value="active">فعال</option><option value="inactive">غیرفعال</option>
        </Select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span role="status">{data ? data.total.toLocaleString("fa-IR") + " مورد" : !current ? "در حال دریافت فهرست…" : ""}</span>
        {filtered && <button className="cursor-pointer font-semibold text-emerald-800" onClick={() => reset()}>پاک کردن فیلترها</button>}
      </div>
      {!current && <Skeleton className="h-40" />}
      {current?.error && <div role="alert" className="text-sm text-red-700">{current.error} <Button variant="ghost" onClick={reload}>تلاش دوباره</Button></div>}
      {data && (!data.rows.length ? <EmptyState title={filtered ? "نتیجه‌ای با این فیلترها پیدا نشد" : "هنوز موردی ثبت نشده است"}
        description={!filtered && canWrite ? "برای شروع، دکمهٔ ثبت بالای صفحه را بزنید." : undefined} /> :
        <table className="block w-full text-sm lg:table lg:table-fixed">
          <caption className="sr-only">{title}</caption>
          <thead className="hidden bg-canvas text-slate-600 lg:table-header-group"><tr>
            {columns.map(col => <th scope="col" key={col.label} className="p-3 text-start font-medium">{col.label}</th>)}
            <th scope="col" className="w-24 p-3 text-start font-medium">وضعیت</th>
            {canWrite && <th scope="col" className="w-36 p-3 text-end font-medium">عملیات</th>}
          </tr></thead>
          <tbody className="grid gap-3 lg:table-row-group">
            {data.rows.map(item => <tr key={item.id} className="grid gap-3 rounded-xl border border-slate-200 p-4 hover:bg-slate-50/60 lg:table-row lg:border-x-0 lg:border-b-0">
              {columns.map((col, index) => <td className="flex min-w-0 items-center justify-between gap-2 wrap-anywhere lg:table-cell lg:p-3" key={col.label}>
                {index > 0 && <span className="shrink-0 text-xs text-muted lg:hidden">{col.label}</span>}
                {col.render(item)}
              </td>)}
              <td className="lg:p-3"><Badge tone={item.isActive ? "success" : "neutral"}>{item.isActive ? "فعال" : "غیرفعال"}</Badge></td>
              {canWrite && <td><div className="flex flex-wrap items-center justify-end gap-1">
                  <Button variant="ghost" className="px-3" title="ویرایش" aria-label={"ویرایش " + item.name}
                    onClick={() => show({ kind: "edit", item })}><Pencil size={17} /></Button>
                  <Button variant="ghost" className={`px-3 ${item.isActive ? "text-rose-700" : "text-emerald-700"}`}
                    aria-label={(item.isActive ? "غیرفعال کردن " : "فعال کردن ") + item.name} title={item.isActive ? "غیرفعال کردن" : "فعال کردن"}
                    onClick={() => show({ kind: "status", item })}><Power size={17} /></Button>
              </div></td>}
            </tr>)}
          </tbody>
        </table>)}
      {pagination}
    </div>
    {panels}
  </section>;
}
