import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { config } from "dotenv";
import { z } from "zod";

config({ path: ".env.local", quiet: true });
const baseUrl = (process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434").replace(/\/$/, "");
const model = process.env.OLLAMA_MODEL ?? "qwen3.5:4b";
const fiscalYearId = "cmwqra0a1000008l70a000001";
const revenueId = "cmwqra0a1000008l70a000002", expenseId = "cmwqra0a1000008l70a000003", cashId = "cmwqra0a1000008l70a000004";
const customerId = "cmwqra0a1000008l70a000005", productId = "cmwqra0a1000008l70a000006";

const financial = z.strictObject({ kind: z.enum(["INCOME", "EXPENSE"]), fiscalYearId: z.literal(fiscalYearId), date: z.iso.date(), amount: z.string().regex(/^[1-9]\d*$/), description: z.string().min(1), paymentMethod: z.enum(["CASH", "BANK_TRANSFER", "OTHER"]), categoryAccountId: z.enum([revenueId, expenseId]), settlementAccountId: z.literal(cashId) });
const invoice = z.strictObject({ kind: z.literal("INVOICE"), fiscalYearId: z.literal(fiscalYearId), customerId: z.literal(customerId), date: z.iso.date(), description: z.string().nullable(), lines: z.array(z.strictObject({ productId: z.literal(productId), quantity: z.string().regex(/^(0|[1-9]\d{0,14})(\.\d{1,3})?$/), unitPrice: z.string().regex(/^(0|[1-9]\d*)$/), discountAmount: z.string().regex(/^(0|[1-9]\d*)$/), taxAmount: z.string().regex(/^(0|[1-9]\d*)$/) })).min(1) });
const scenarios = [
  { name: "درآمد نقدی", schema: financial, prompt: "یک درآمد نقدی ۵۰۰۰۰۰ ریالی برای خدمات طراحی در تاریخ 2026-11-28 بساز.", extra: "برای درآمد فقط categoryAccountId برابر cmwqra0a1000008l70a000002 انتخاب کن." },
  { name: "هزینه نقدی", schema: financial, prompt: "یک هزینه نقدی ۳۰۰۰۰۰ ریالی برای خرید لوازم در تاریخ 2026-11-28 بساز.", extra: "برای هزینه فقط categoryAccountId برابر cmwqra0a1000008l70a000003 انتخاب کن." },
  { name: "فاکتور فروش", schema: invoice, prompt: "یک فاکتور فروش برای مشتری موجود، یک عدد خدمت طراحی با قیمت ۷۰۰۰۰۰ ریال در تاریخ 2026-11-28 بساز.", extra: "برای فاکتور customerId برابر cmwqra0a1000008l70a000005 و productId برابر cmwqra0a1000008l70a000006 انتخاب کن." },
];
const normalize = (value) => typeof value === "string" ? value.replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632)) : Array.isArray(value) ? value.map(normalize) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item)])) : value;

const tags = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(5_000) });
assert.ok(tags.ok, "Ollama service is not available");
assert.ok((await tags.json()).models?.some((item) => item.name === model), `Model ${model} is not installed`);

const results = [];
for (const scenario of scenarios) {
  const started = performance.now();
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({ model, stream: false, think: false, format: z.toJSONSchema(scenario.schema), options: { temperature: 0 }, messages: [
      { role: "system", content: `فقط یک JSON معتبر مطابق schema برگردان؛ بدون markdown و توضیح. مقدارهای پولی باید رشته ارقام لاتین بدون واحد، جداکننده یا شیء باشند؛ مثال: "500000". quantity هم فقط رشته عددی است؛ مثال: "1". سال مالی ${fiscalYearId} است. حساب صندوق ${cashId} است. ${scenario.extra}` },
      { role: "user", content: scenario.prompt },
    ] }),
  });
  const elapsedMs = Math.round(performance.now() - started);
  assert.ok(response.ok, `${scenario.name}: ${response.status}`);
  const body = await response.json();
  const parsed = scenario.schema.safeParse(normalize(JSON.parse(body.message?.content ?? "")));
  assert.ok(parsed.success, `${scenario.name}: ${parsed.error?.message ?? "invalid JSON"}; output=${body.message?.content ?? ""}`);
  if (scenario.name === "درآمد نقدی") assert.equal(parsed.data.kind, "INCOME");
  if (scenario.name === "هزینه نقدی") assert.equal(parsed.data.kind, "EXPENSE");
  results.push({ scenario: scenario.name, elapsedMs, evalCount: body.eval_count ?? null, response: parsed.data });
}
console.log(JSON.stringify({ model, results }, null, 2));
