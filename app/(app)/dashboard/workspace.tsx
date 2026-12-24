"use client";

import { CommandProvider } from "./commands";
import { CommandMenu } from "./command-menu";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CalendarDays, ChartNoAxesColumnIncreasing, ChevronDown, ChevronLeft,
  CircleUserRound, Menu, PanelRightClose, PanelRightOpen, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/primitives";
import { currentDestination, sections } from "./navigation";

type Current = ReturnType<typeof currentDestination>;
const row = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-start text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-emerald-300";

function Navigation({ current, close }: { current: Current; close?: () => void }) {
  const id = useId();
  const [expanded, setExpanded] = useState(current?.section.title);
  return <>
    <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-white/10 px-5">
      <Link href="/dashboard" onNavigate={close} className="flex items-center gap-3 rounded-lg">
        <span className="grid size-10 place-items-center rounded-xl bg-emerald-300 text-emerald-950">
          <ChartNoAxesColumnIncreasing size={26} strokeWidth={3} />
        </span>
        <span className="font-modam text-2xl font-bold text-white">حسابا</span>
      </Link>
      {close && <Dialog.Close asChild><button type="button" className="rounded-lg p-2 text-white hover:bg-white/10" aria-label="بستن منو"><X /></button></Dialog.Close>}
    </div>
    <nav aria-label="منوی اصلی" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-4 pb-8 [scrollbar-width:thin]">
      {sections.map(({ title, links, icon: Icon }, index) => {
        const open = expanded === title;
        const active = current?.section.title === title;
        const listId = id + index;
        return <div key={title} className={index === 3 ? "mt-4 border-t border-white/10 pt-3" : ""}>
          {Icon ? <button type="button" aria-expanded={open} aria-controls={listId}
            onClick={() => setExpanded(open ? undefined : title)}
            className={`${row} cursor-pointer hover:bg-white/10 ${active ? "text-emerald-300" : "text-slate-200"}`}>
            <Icon size={19} aria-hidden />{title}
            <ChevronDown size={16} aria-hidden className={`ms-auto motion-safe:transition-transform ${open ? "rotate-180" : ""}`} />
          </button> : index > 0 && <p className="mt-5 mb-2 px-3 text-xs font-medium text-slate-400">{title}</p>}
          <ul id={listId} hidden={!!Icon && !open} className={Icon ? "my-1 border-s border-white/15 ps-1" : "space-y-1"}>
            {links.map(({ title: label, href, icon: ItemIcon }) => {
              const selected = current?.link.href === href;
              const ai = href === "/dashboard/assistant";
              const style = selected
                ? ai ? "bg-ai text-white" : "bg-emerald-300 text-emerald-950"
                : ai ? "bg-violet-400/10 text-violet-200 hover:bg-violet-400/20" : "text-slate-200 hover:bg-white/10 hover:text-white";
              return <li key={href}>
                <Link href={href} onNavigate={close} aria-current={selected ? "page" : undefined}
                  className={`${row} ${style}`}>
                  <ItemIcon size={Icon ? 16 : 19} className="shrink-0" aria-hidden />
                  {label}
                </Link>
              </li>;
            })}
          </ul>
        </div>;
      })}
    </nav>
  </>;
}

const sidebar = "flex-col bg-[#102b30]";

function MobileMenu({ current }: { current: Current }) {
  const [open, setOpen] = useState(false);
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger asChild>
      <Button className="px-3 lg:hidden" variant="outline" aria-label="باز کردن منو"><Menu size={20} /></Button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/45 print:hidden" />
      <Dialog.Content dir="rtl" aria-describedby={undefined}
        className={`${sidebar} flex fixed inset-y-0 right-0 z-[51] w-72 max-w-[90vw] shadow-2xl print:hidden`}>
        <Dialog.Title className="sr-only">منوی حسابا</Dialog.Title>
        <Navigation current={current} close={() => setOpen(false)} />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function Workspace({ children, organizationPicker, signOut, date, canWrite }: {
  canWrite?: boolean;
  children: ReactNode; organizationPicker?: ReactNode; signOut: ReactNode; date: string;
}) {
  const path = usePathname();
  const current = currentDestination(path);
  const [collapsed, setCollapsed] = useState(false);
  return <CommandProvider><div className="flex min-h-screen bg-canvas text-ink print:block print:min-h-0 print:bg-white" dir="rtl">
    <a href="#workspace-main" className="sr-only z-50 bg-white focus:not-sr-only focus:fixed focus:p-3">رفتن به محتوای اصلی</a>
    <aside id="workspace-sidebar" className={`${sidebar} sticky top-0 hidden h-dvh w-64 shrink-0 print:hidden ${collapsed ? "" : "lg:flex print:lg:hidden"}`}>
      <Navigation key={path} current={current} />
    </aside>
    <div className="min-w-0 flex-1">
      <header className="border-b border-slate-200 bg-surface px-4 sm:px-7 print:hidden">
        <div className="flex min-h-16 items-center gap-1 sm:min-h-[76px] sm:gap-2 xl:gap-4">
          <MobileMenu current={current} />
          <Button variant="outline" className="hidden px-3 lg:inline-flex" aria-controls="workspace-sidebar"
            aria-expanded={!collapsed} aria-label={collapsed ? "نمایش منوی کناری" : "جمع کردن منوی کناری"}
            onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelRightOpen size={19} /> : <PanelRightClose size={19} />}
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {current?.section.icon && <span className="hidden items-center gap-2 text-sm text-muted sm:flex">
              {current.section.title}<ChevronLeft size={15} aria-hidden />
            </span>}
            <span className="truncate font-modam text-lg font-bold">{current?.link.title ?? "داشبورد"}</span>
          </div>
          <span className="hidden items-center gap-2 text-sm text-slate-600 xl:flex">
            <CalendarDays size={17} aria-hidden />{date}
          </span>
          <CommandMenu canWrite={canWrite ?? true} live={canWrite !== undefined} />
          <Link href="/dashboard/profile" aria-label="پروفایل و امنیت" title="پروفایل و امنیت"
            className="hidden sm:block rounded-full bg-emerald-50 p-2.5 text-emerald-800 hover:bg-emerald-100">
            <CircleUserRound size={22} />
          </Link>
          {signOut}
        </div>
        {organizationPicker && <div className="border-t border-slate-100 py-3">{organizationPicker}</div>}
      </header>
      <main id="workspace-main" tabIndex={-1} className="w-full px-4 py-6 sm:px-7 sm:py-8 print:p-0">{children}</main>
    </div>
  </div></CommandProvider>;
}
