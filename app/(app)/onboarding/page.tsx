import { AuthFrame } from "@/components/auth-frame";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { OrganizationForm } from "./organization-form";

export const instant = false;

export default async function OnboardingPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/sign-in");
  }

  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id },
    select: { id: true },
  });

  if (membership) {
    redirect("/dashboard");
  }

  return <AuthFrame step={2} title="فضای کاری خود را بسازید"
    description="نام کسب‌وکارتان را وارد کنید. بعد از ساخت سازمان می‌توانید سال مالی و حساب‌ها را در داشبورد تنظیم کنید.">
    <OrganizationForm />
  </AuthFrame>;
}
