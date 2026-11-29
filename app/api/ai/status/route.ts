import { auth } from "@/lib/auth";
import { getOllamaServiceStatus } from "@/lib/ollama";

const options = { headers: { "Cache-Control": "private, no-store" } };

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "ابتدا وارد حساب شوید." }, { ...options, status: 401 });

  const status = await getOllamaServiceStatus();
  if (status.state === "READY") return Response.json({ available: true, model: status.model }, options);
  if (status.state === "MODEL_NOT_FOUND") {
    return Response.json({ available: false, code: status.state, model: status.model, error: "مدل انتخاب‌شده در Ollama نصب نشده است." }, { ...options, status: 503 });
  }
  if (status.state === "MISCONFIGURED") {
    return Response.json({ available: false, code: status.state, model: status.model, error: "تنظیمات سرویس محلی Ollama معتبر نیست." }, { ...options, status: 503 });
  }
  return Response.json({ available: false, code: status.state, model: status.model, error: "ارتباط با سرویس محلی Ollama برقرار نشد." }, { ...options, status: 503 });
}
