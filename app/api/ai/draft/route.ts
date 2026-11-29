import { aiDraftContext, aiDraftRequestSchema, aiDraftSchema, aiDraftSystemMessage, aiMasterDataDraftContext, aiMasterDataDraftSchema, aiMasterDataDraftSystemMessage, normalizeAiDraftValue, validateAiDraft, validateAiMasterDataDraft } from "@/lib/ai-draft";
import { requestOllamaJson } from "@/lib/ollama";
import { organizationContext, organizationContextError } from "@/lib/organization-context";
import { z } from "zod";

const options = { headers: { "Cache-Control": "private, no-store" } };

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return Response.json({ error: "مبدأ درخواست معتبر نیست." }, { ...options, status: 403 });
  const context = await organizationContext(request, 403).catch((error: unknown) => error instanceof Error ? error : new Error("Organization resolution failed"));
  if (context instanceof Error) return organizationContextError(context) ?? Response.json({ error: "دریافت سازمان انجام نشد." }, { ...options, status: 500 });
  if (context.role === "VIEWER") return Response.json({ error: "نقش مشاهده‌گر اجازه ساخت پیش‌نویس ندارد." }, { ...options, status: 403 });
  const input = aiDraftRequestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "درخواست ساخت پیش‌نویس معتبر نیست." }, { ...options, status: 400 });
  try {
    if (input.data.scope === "MASTER_DATA") {
      const reference = await aiMasterDataDraftContext(context);
      if (!reference) return Response.json({ error: "سازمان پیدا نشد." }, { ...options, status: 404 });
      const generated = await requestOllamaJson([{ role: "system", content: aiMasterDataDraftSystemMessage(reference) }, { role: "user", content: input.data.message }], z.toJSONSchema(aiMasterDataDraftSchema) as Record<string, unknown>);
      if (!generated.ok) return Response.json({ error: generated.code === "INVALID_RESPONSE" ? "پاسخ ساخت‌یافتهٔ مدل معتبر نیست." : "ارتباط با Ollama برقرار نشد." }, { ...options, status: 503 });
      const draft = aiMasterDataDraftSchema.safeParse(normalizeAiDraftValue(generated.value));
      if (!draft.success || !await validateAiMasterDataDraft(context, draft.data)) return Response.json({ error: "پیشنهاد مدل با قواعد سامانه یا داده‌های فعال سازگار نیست؛ هیچ پیش‌نویسی ایجاد نشد." }, { ...options, status: 422 });
      return Response.json({ draft: draft.data, requiresConfirmation: true, persisted: false }, options);
    }
    const reference = await aiDraftContext(context, input.data.fiscalYearId!);
    if (!reference) return Response.json({ error: "سال مالی پیدا نشد." }, { ...options, status: 404 });
    const generated = await requestOllamaJson([{ role: "system", content: aiDraftSystemMessage(reference) }, { role: "user", content: input.data.message }], z.toJSONSchema(aiDraftSchema) as Record<string, unknown>);
    if (!generated.ok) return Response.json({ error: generated.code === "INVALID_RESPONSE" ? "پاسخ ساخت‌یافتهٔ مدل معتبر نیست." : "ارتباط با Ollama برقرار نشد." }, { ...options, status: 503 });
    const draft = aiDraftSchema.safeParse(normalizeAiDraftValue(generated.value));
    if (!draft.success || draft.data.fiscalYearId !== input.data.fiscalYearId || !await validateAiDraft(context, draft.data)) return Response.json({ error: "پیشنهاد مدل با قواعد مالی یا داده‌های فعال سازگار نیست؛ هیچ پیش‌نویسی ایجاد نشد." }, { ...options, status: 422 });
    return Response.json({ draft: draft.data, requiresConfirmation: true, persisted: false }, options);
  } catch (error) {
    const contextError = organizationContextError(error);
    if (contextError) return contextError;
    console.error("AI draft generation failed", error);
    return Response.json({ error: "ساخت پیش‌نویس هوشمند انجام نشد." }, { ...options, status: 500 });
  }
}
