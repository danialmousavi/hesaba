import "server-only";
import { chatLines } from "./chat-lines";

const DEFAULT_BASE_URL = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "qwen3.5:4b";
const STATUS_TIMEOUT_MS = 4_000;
const CHAT_TIMEOUT_MS = 45_000;

type OllamaTag = { name?: unknown };

export type OllamaServiceStatus =
  | { state: "READY"; model: string }
  | { state: "MODEL_NOT_FOUND"; model: string }
  | { state: "UNAVAILABLE"; model: string }
  | { state: "MISCONFIGURED"; model: string };

function configuredModel() {
  const model = (process.env.OLLAMA_MODEL ?? DEFAULT_MODEL).trim();
  return model.length > 0 && model.length <= 128 ? model : DEFAULT_MODEL;
}

function configuredBaseUrl() {
  const value = (process.env.OLLAMA_BASE_URL ?? DEFAULT_BASE_URL).trim();
  try {
    const url = new URL(value);
    const localHost = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "::1";
    if ((url.protocol !== "http:" && url.protocol !== "https:") || !localHost || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function endpoint(baseUrl: URL, path: string) {
  return new URL(path, baseUrl.pathname.endsWith("/") ? baseUrl : new URL(`${baseUrl.pathname}/`, baseUrl));
}

function tagNames(payload: unknown) {
  if (!payload || typeof payload !== "object" || !("models" in payload) || !Array.isArray(payload.models)) return null;
  const names = new Set<string>();
  for (const tag of payload.models as OllamaTag[]) if (typeof tag?.name === "string") names.add(tag.name);
  return names;
}

/**
 * Checks only Ollama's local model catalogue. It never sends user or financial data.
 */
export async function getOllamaServiceStatus(): Promise<OllamaServiceStatus> {
  const model = configuredModel();
  const baseUrl = configuredBaseUrl();
  if (!baseUrl) return { state: "MISCONFIGURED", model };

  const tagsEndpoint = endpoint(baseUrl, "api/tags");
  try {
    const response = await fetch(tagsEndpoint, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(STATUS_TIMEOUT_MS),
    });
    if (!response.ok) return { state: "UNAVAILABLE", model };
    const names = tagNames(await response.json().catch(() => null));
    if (!names) return { state: "UNAVAILABLE", model };
    return names.has(model) ? { state: "READY", model } : { state: "MODEL_NOT_FOUND", model };
  } catch {
    return { state: "UNAVAILABLE", model };
  }
}

/** Sends a bounded, non-streaming request to the configured local Ollama model. */
export async function requestOllamaJson(messages: Array<{ role: "system" | "user"; content: string }>, format: "json" | Record<string, unknown> = "json") {
  const model = configuredModel();
  const baseUrl = configuredBaseUrl();
  if (!baseUrl) return { ok: false as const, code: "MISCONFIGURED" as const };
  try {
    const response = await fetch(endpoint(baseUrl, "api/chat"), {
      method: "POST",
      headers: { "content-type": "application/json", Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
      body: JSON.stringify({ model, stream: false, think: false, format, options: { temperature: 0 }, messages }),
    });
    if (!response.ok) return { ok: false as const, code: "UNAVAILABLE" as const };
    const body: unknown = await response.json().catch(() => null);
    if (!body || typeof body !== "object" || !("message" in body) || !body.message || typeof body.message !== "object" || !("content" in body.message) || typeof body.message.content !== "string") return { ok: false as const, code: "INVALID_RESPONSE" as const };
    if (body.message.content.length > 100_000) return { ok: false as const, code: "INVALID_RESPONSE" as const };
    return { ok: true as const, value: JSON.parse(body.message.content) as unknown };
  } catch (error) {
    if (error instanceof SyntaxError) return { ok: false as const, code: "INVALID_RESPONSE" as const };
    return { ok: false as const, code: "UNAVAILABLE" as const };
  }
}

/** Sends a bounded local-only conversational request. No organization data is included by this helper. */
export async function requestOllamaText(messages: Array<{ role: "system" | "user" | "assistant"; content: string }>) {
  const model = configuredModel();
  const baseUrl = configuredBaseUrl();
  if (!baseUrl) return { ok: false as const, code: "MISCONFIGURED" as const };
  try {
    const response = await fetch(endpoint(baseUrl, "api/chat"), {
      method: "POST",
      headers: { "content-type": "application/json", Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
      body: JSON.stringify({ model, stream: false, think: false, options: { temperature: 0.2, num_predict: 640 }, messages }),
    });
    if (!response.ok) return { ok: false as const, code: "UNAVAILABLE" as const };
    const body: unknown = await response.json().catch(() => null);
    if (!body || typeof body !== "object" || !("message" in body) || !body.message || typeof body.message !== "object" || !("content" in body.message) || typeof body.message.content !== "string") return { ok: false as const, code: "INVALID_RESPONSE" as const };
    const content = body.message.content.trim();
    if (!content || content.length > 4_000) return { ok: false as const, code: "INVALID_RESPONSE" as const };
    return { ok: true as const, value: content };
  } catch {
    return { ok: false as const, code: "UNAVAILABLE" as const };
  }
}

export async function streamOllamaText(
  messages: Parameters<typeof requestOllamaText>[0],
  signal: AbortSignal,
  navigation?: { title: string; href: string; description: string },
) {
  const baseUrl = configuredBaseUrl();
  if (!baseUrl) return null;
  const model = configuredModel();
  const controller = new AbortController();
  const response = await fetch(endpoint(baseUrl, "api/chat"), {
    method: "POST", cache: "no-store", redirect: "error",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.any([signal, controller.signal, AbortSignal.timeout(90_000)]),
    body: JSON.stringify({ model, stream: true, think: false, options: { temperature: 0.2, num_predict: 640 }, messages }),
  }).catch(() => null);
  if (!response?.ok || !response.body) return null;
  const events = chatLines(response.body);
  const encode = (data: object) => new TextEncoder().encode(JSON.stringify(data) + "\n");
  let length = 0;
  let nonempty = false;
  return new ReadableStream<Uint8Array>({
    async start(output) {
      try {
        for await (const event of events) {
          if (!event || typeof event !== "object" || "error" in event) break;
          const part = "message" in event ? event.message : null;
          const text = part && typeof part === "object" && "content" in part ? part.content : "";
          if (typeof text !== "string" || (length += text.length) > 4000) break;
          if (text) {
            nonempty ||= !!text.trim();
            output.enqueue(encode({ text }));
          }
          if ("done" in event && event.done === true && nonempty) {
            output.enqueue(encode({ done: true, model, navigation }));
            output.close();
            return;
          }
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      if (!controller.signal.aborted) {
        output.enqueue(encode({ error: "پاسخ مدل کامل نشد. دوباره تلاش کنید." }));
        output.close();
      }
    },
    cancel() { controller.abort(); },
  });
}
