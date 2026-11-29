import { aiReadToolInputSchema, runAiReadTool } from "@/lib/ai-read-tools";
import { organizationContext, organizationContextError } from "@/lib/organization-context";

const options = { headers: { "Cache-Control": "private, no-store" } };

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return Response.json({ error: "مبدأ درخواست معتبر نیست." }, { ...options, status: 403 });
  const context = await organizationContext(request, 403).catch((error: unknown) => error instanceof Error ? error : new Error("Organization resolution failed"));
  if (context instanceof Error) return organizationContextError(context) ?? Response.json({ error: "دریافت سازمان انجام نشد." }, { ...options, status: 500 });
  const input = aiReadToolInputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "درخواست ابزار خواندنی معتبر نیست." }, { ...options, status: 400 });
  try {
    const result = await runAiReadTool(context, input.data);
    if (!result) return Response.json({ error: "سال مالی پیدا نشد." }, { ...options, status: 404 });
    return Response.json({ result }, options);
  } catch (error) {
    const contextError = organizationContextError(error);
    if (contextError) return contextError;
    console.error("AI read tool failed", error);
    return Response.json({ error: "اجرای ابزار خواندنی انجام نشد." }, { ...options, status: 500 });
  }
}
