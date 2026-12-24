"use client";

import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

export type Destination = {
  href: string;
  action?: "create" | "INCOME" | "EXPENSE" | "find";
  term?: string;
};

const Commands = createContext<{
  pending: Destination | null;
  navigate: (target: Destination) => void;
  clear: () => void;
} | null>(null);

// The request lives only in this workspace. Back/forward navigation cannot replay it.
export function CommandProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [pending, setPending] = useState<Destination | null>(null);
  function navigate(target: Destination) {
    setPending(target.action ? { ...target } : null);
    if (path !== target.href) router.push(target.href);
    else if (!target.action) window.scrollTo({ top: 0 });
  }
  return <Commands.Provider value={{ pending, navigate, clear: () => setPending(null) }}>
    {children}
  </Commands.Provider>;
}

export function useNavigate() {
  const context = useContext(Commands);
  if (!context) throw new Error("Missing CommandProvider");
  return context.navigate;
}

export function useWorkspaceCommand(href: string, handler: (destination: Destination) => void) {
  const context = useContext(Commands);
  const pending = context?.pending;
  const path = usePathname();
  const deliver = useEffectEvent((target: Destination) => {
    context?.clear();
    handler(target);
  });
  useEffect(() => {
    if (!pending || pending.href !== href || path !== href) return;
    const frame = requestAnimationFrame(() => deliver(pending));
    return () => cancelAnimationFrame(frame);
  }, [path, pending, href]);
}

export function focusTarget(id: string) {
  const target = document.getElementById(id);
  target?.scrollIntoView({ block: "center" });
  target?.focus({ preventScroll: true });
}
