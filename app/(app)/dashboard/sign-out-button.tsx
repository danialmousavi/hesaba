"use client";

import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSignOut() {
    setErrorMessage(null);
    setIsSigningOut(true);

    try {
      const { error } = await authClient.signOut();

      if (error) {
        setErrorMessage(error.message || "خروج از حساب انجام نشد. دوباره تلاش کنید.");
        return;
      }

      router.replace("/sign-in");
      router.refresh();
    } catch {
      setErrorMessage("ارتباط با سرویس خروج برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="relative text-left">
      <Button variant="ghost" className="px-3 hover:text-red-700" aria-label="خروج از حساب" title="خروج از حساب" loading={isSigningOut}
        onClick={handleSignOut}
        type="button"
      >
        {!isSigningOut && <LogOut size={18} aria-hidden />}
        <span className="hidden sm:inline">{isSigningOut ? "در حال خروج…" : "خروج از حساب"}</span>
      </Button>
      {errorMessage ? (
        <p className="absolute left-0 z-10 mt-2 w-52 rounded-xl bg-red-50 p-3 text-xs text-red-700 shadow-sm" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
