import { assistantWorkflow, assistantWorkflowInputSchema } from "@/lib/assistant-workflows";
import { organizationContext, organizationContextError } from "@/lib/organization-context";

const options = { headers: { "Cache-Control": "private, no-store" } };

/** Returns safe, real choices for interactive assistant forms. This route never writes. */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return Response.json({ error: "مبدأ درخواست معتبر نیست." }, { ...options, status: 403 });
  const context = await organizationContext(request, 403).catch((error: unknown) => error instanceof Error ? error : new Error("Organization resolution failed"));
  if (context instanceof Error) return organizationContextError(context) ?? Response.json({ error: "دریافت سازمان انجام نشد." }, { ...options, status: 500 });
  if (context.role === "VIEWER") return Response.json({ error: "مشاهده‌گر اجازهٔ ثبت ندارد." }, { ...options, status: 403 });
  const input = assistantWorkflowInputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "درخواست گردش کار دستیار معتبر نیست." }, { ...options, status: 400 });
  try {
    return Response.json({ workflow: await assistantWorkflow(context, input.data) }, options);
  } catch (error) {
    const contextError = organizationContextError(error);
    if (contextError) return contextError;
    console.error("Assistant workflow read failed", error);
    return Response.json({ error: "آماده‌سازی فرم دستیار انجام نشد." }, { ...options, status: 500 });
  }
}
