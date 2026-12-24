import { AuthFrame } from "@/components/auth-frame";
import { AuthForm } from "@/components/auth-form";

export default function SignInPage() {
  return <AuthFrame title="به حسابا خوش آمدید" description="برای ورود به فضای کاری، ایمیل و رمز عبورتان را وارد کنید.">
    <AuthForm />
  </AuthFrame>;
}
