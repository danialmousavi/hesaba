"use client";

import * as Dialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Hint from "@radix-ui/react-tooltip";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Command } from "cmdk";
import { useState, type ReactElement, type ReactNode } from "react";
import { Button } from "./primitives";

type PanelProps = {
  title: string;
  description: string;
  children: ReactNode;
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  initialFocusId?: string;
};

function Panel({ title, description, children, trigger, open, onOpenChange, drawer, initialFocusId }: PanelProps & { drawer?: boolean }) {
  const position = drawer
    ? "inset-y-0 right-0 w-full max-w-md rounded-none"
    : "top-1/2 left-1/2 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl";
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[60] bg-slate-950/40" />
      <Dialog.Content dir="rtl" onOpenAutoFocus={event => {
        const target = initialFocusId && document.getElementById(initialFocusId);
        if (target) { event.preventDefault(); target.focus(); }
      }} className={`fixed z-[61] overflow-y-auto bg-surface p-5 text-ink shadow-xl sm:p-6 ${position}`}>
        <div className="flex items-center justify-between gap-3">
          <Dialog.Title className="font-modam text-xl font-bold">{title}</Dialog.Title>
          <Dialog.Close asChild><Button variant="ghost" aria-label="بستن"><X size={18} /></Button></Dialog.Close>
        </div>
        <Dialog.Description className="mb-5 text-sm leading-7 text-slate-600">{description}</Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function Modal(props: PanelProps) {
  return <Panel {...props} />;
}

export function Drawer(props: PanelProps) {
  return <Panel {...props} drawer />;
}

export function ConfirmDialog({ onConfirm, confirmLabel = "تأیید", destructive, ...props }:
  Omit<PanelProps, "children"> & { onConfirm: () => void; confirmLabel?: string; destructive?: boolean }) {
  return <Modal {...props}>
    <div className="flex flex-wrap justify-end gap-2">
      <Dialog.Close asChild><Button variant="outline">انصراف</Button></Dialog.Close>
      <Dialog.Close asChild><Button variant={destructive ? "danger" : "primary"} onClick={onConfirm}>{confirmLabel}</Button></Dialog.Close>
    </div>
  </Modal>;
}

export function Tooltip({ children, text }: { children: ReactElement; text: string }) {
  return <Hint.Provider delayDuration={300}><Hint.Root>
    <Hint.Trigger asChild>{children}</Hint.Trigger>
    <Hint.Portal><Hint.Content sideOffset={6} className="z-[80] max-w-64 rounded-lg bg-ink px-3 py-2 text-xs text-white">
      {text}
    </Hint.Content></Hint.Portal>
  </Hint.Root></Hint.Provider>;
}

export function Dropdown({ trigger, items }: {
  trigger: ReactElement; items: { label: string; onSelect: () => void; disabled?: boolean }[];
}) {
  return <Menu.Root dir="rtl">
    <Menu.Trigger asChild>{trigger}</Menu.Trigger>
    <Menu.Portal>
      <Menu.Content sideOffset={6} align="start" className="z-[70] min-w-44 rounded-xl border border-slate-200 bg-surface p-1 shadow-lg">
        {items.map(item => <Menu.Item key={item.label} onSelect={item.onSelect} disabled={item.disabled}
          className="cursor-pointer rounded-lg px-3 py-2 text-sm outline-none data-disabled:opacity-50 data-highlighted:bg-emerald-50">
          {item.label}
        </Menu.Item>)}
      </Menu.Content>
    </Menu.Portal>
  </Menu.Root>;
}

export function SearchableSelect({ label, value, options, onChange, disabled }: {
  label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.value === value);
  return <Modal title={label} description="نام را جست‌وجو کنید یا از فهرست انتخاب کنید." open={open} onOpenChange={setOpen}
    trigger={<Button disabled={disabled} aria-label={`${label}، ${selected?.label ?? "انتخاب نشده"}`} variant="outline" className="w-full justify-between">
      {selected?.label ?? label}<ChevronsUpDown size={16} />
    </Button>}>
    <Command label={label}>
      <Command.Input placeholder="جست‌وجو…" className="hs-field" />
      <Command.List className="mt-2 max-h-60 overflow-y-auto">
        <Command.Empty className="p-3 text-sm text-muted">نتیجه‌ای پیدا نشد.</Command.Empty>
        {options.map(option => <Command.Item key={option.value} value={option.value} keywords={[option.label]}
          onSelect={() => { onChange(option.value); setOpen(false); }}
          className="flex cursor-pointer items-center justify-between rounded-lg p-3 text-sm data-[selected=true]:bg-emerald-50">
          {option.label}{option.value === value && <Check size={16} />}
        </Command.Item>)}
      </Command.List>
    </Command>
  </Modal>;
}
