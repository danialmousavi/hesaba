import { AuthFrame } from "@/components/auth-frame";
import { AuthForm } from "@/components/auth-form";

export default function SignUpPage() {
  return <AuthFrame step={1} title="ساخت حساب کاربری" description="مشخصات خود را وارد کنید. در مرحله بعد، فضای کسب‌وکارتان را می‌سازید.">
    <AuthForm register />
  </AuthFrame>;
}
