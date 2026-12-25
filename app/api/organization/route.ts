import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { guardOrganizationWrite, organizationContext, organizationContextError } from "@/lib/organization-context";

const settings = z.strictObject({ name: z.string().trim().min(2).max(100), organizationId: z.string().min(1) });

export async function PATCH(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
  }
  try {
    const member = await organizationContext(request);
    if (member.role !== "ADMIN") return Response.json({ error: "ویرایش سازمان فقط برای مدیر مجاز است." }, { status: 403 });
    const parsed = settings.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "نام سازمان باید بین ۲ تا ۱۰۰ نویسه باشد." }, { status: 400 });
    if (parsed.data.organizationId !== member.organizationId) {
      return Response.json({ error: "سازمان تغییر کرده است. صفحه را دوباره بارگذاری کنید." }, { status: 409 });
    }
    const organization = await prisma.$transaction(async tx => {
      await guardOrganizationWrite(tx, member, request, ["ADMIN"]);
      return tx.organization.update({
        where: { id: member.organizationId, memberships: { some: { userId: member.userId, role: "ADMIN" } } },
        data: { name: parsed.data.name }, select: { name: true },
      });
    });
    return Response.json({ organization });
  } catch (error) {
    return organizationContextError(error) ?? Response.json({ error: "ذخیرهٔ نام سازمان انجام نشد." }, { status: 500 });
  }
}
