"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button, Input } from "./ui/primitives";

export function AuthForm({ register = false }: { register?: boolean }) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const values = new FormData(event.currentTarget);
    const name = String(values.get("name") ?? "").trim();
    const email = String(values.get("email") ?? "").trim();
    const password = String(values.get("password") ?? "");
    if (!email || !password || (register && !name)) {
      setError("لطفاً همهٔ فیلدها را تکمیل کنید.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = register
        ? await authClient.signUp.email({ name, email, password })
        : await authClient.signIn.email({ email, password });
      if (result.error) {
        const { status, code } = result.error;
        if (status === 429) setError("تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.");
        else if (code === "INVALID_EMAIL") setError("نشانی ایمیل معتبر نیست.");
        else if (status >= 500) setError("سرویس حساب کاربری در دسترس نیست. دوباره تلاش کنید.");
        else if (register) setError("ثبت‌نام انجام نشد. اگر قبلاً با این ایمیل حساب ساخته‌اید، وارد شوید.");
        else setError("ورود انجام نشد. ایمیل و رمز عبور را بررسی کنید.");
        setPending(false);
        return;
      }
      router.replace(register ? (result.data?.token ? "/onboarding" : "/sign-in") : "/dashboard");
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
      setPending(false);
    }
  }

  return <>
    <form onSubmit={submit} className="mt-7 space-y-5" aria-busy={pending}>
      {register && <div>
        <label className="text-sm font-medium" htmlFor="name">نام و نام خانوادگی</label>
        <div className="relative mt-2">
          <UserRound size={18} className="absolute top-3.5 right-4 text-muted" />
          <Input id="name" name="name" autoComplete="name" placeholder="مثلاً سارا احمدی" required className="h-12 pr-11" />
        </div>
      </div>}
      <div>
        <label className="text-sm font-medium" htmlFor="email">ایمیل</label>
        <div className="relative mt-2">
          <Mail size={18} className="absolute top-3.5 right-4 text-muted" />
          <Input id="email" name="email" type="email" autoComplete="email" dir="ltr" placeholder="name@example.com" required className="h-12 pr-11" />
        </div>
      </div>
      <div>
        <label className="text-sm font-medium" htmlFor="password">رمز عبور</label>
        <div className="relative mt-2">
          <LockKeyhole size={18} className="absolute top-3.5 right-4 text-muted" />
          <Input id="password" name="password" dir="ltr" type={visible ? "text" : "password"}
            autoComplete={register ? "new-password" : "current-password"} minLength={register ? 8 : undefined}
            aria-describedby={register ? "password-hint" : undefined} required className="h-12 px-12" />
          <button type="button" aria-label={visible ? "پنهان کردن رمز عبور" : "نمایش رمز عبور"}
            className="absolute inset-y-0 left-0 grid w-12 cursor-pointer place-items-center rounded-lg text-slate-600 hover:text-emerald-800"
            onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button>
        </div>
        {register && <p id="password-hint" className="mt-2 text-xs text-slate-600">رمز عبور باید حداقل ۸ نویسه داشته باشد.</p>}
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm leading-6 text-red-800">{error}</p>}
      <Button type="submit" className="h-12 w-full" loading={pending}>
        {pending ? "لطفاً صبر کنید…" : register ? "ثبت‌نام و ادامه" : "ورود به حسابا"}
        {!pending && <ArrowLeft size={17} />}
      </Button>
    </form>
    <p className="mt-7 text-center text-sm text-slate-600">
      {register ? "حساب دارید؟ " : "حساب ندارید؟ "}
      <Link href={register ? "/sign-in" : "/sign-up"} className="font-bold text-emerald-800 hover:underline">
        {register ? "وارد شوید" : "ثبت‌نام کنید"}
      </Link>
    </p>
  </>;
}
