/** One call interface for every provider. Server only: the API key never leaves it. */
import { PROVIDERS, type ProviderId } from "./providers";

export type LlmError = "key" | "model" | "quota" | "down" | "empty";
export type LlmResult = { ok: true; text: string } | { ok: false; error: LlmError };
export type Message = { role: "user" | "assistant"; content: string };
export type LlmRequest = { provider: ProviderId; model: string; apiKey: string; system: string; messages: Message[] };

const TIMEOUT_MS = 45_000;
// Generous on purpose: reasoning models spend part of this before they write the answer.
const MAX_TOKENS = 4096;

const fail = (status: number): LlmResult => ({ ok: false, error: status === 401 || status === 403 ? "key" : status === 404 || status === 400 ? "model" : status === 429 || status === 402 ? "quota" : "down" });

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function callModel(req: LlmRequest, doFetch: typeof fetch = fetch): Promise<LlmResult> {
  const def = PROVIDERS[req.provider];
  const base = process.env[`AI_BASE_${req.provider.toUpperCase()}`] || def.base; // override for tests and local mocks
  const post = (url: string, headers: Record<string, string>, body: unknown) =>
    doFetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
  try {
    let text = "";
    if (def.api === "anthropic") {
      const r = await post(`${base}/v1/messages`, { "x-api-key": req.apiKey, "anthropic-version": "2023-06-01" }, { model: req.model, max_tokens: MAX_TOKENS, system: req.system, messages: req.messages });
      if (!r.ok) return fail(r.status);
      const j = (await r.json()) as Json;
      text = (j.content ?? []).filter((b: Json) => b.type === "text").map((b: Json) => b.text).join("");
    } else if (def.api === "gemini") {
      const r = await post(`${base}/models/${encodeURIComponent(req.model)}:generateContent`, { "x-goog-api-key": req.apiKey }, {
        systemInstruction: { parts: [{ text: req.system }] },
        contents: req.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: MAX_TOKENS },
      });
      if (!r.ok) return fail(r.status);
      const j = (await r.json()) as Json;
      text = (j.candidates?.[0]?.content?.parts ?? []).map((p: Json) => p.text ?? "").join("");
    } else {
      const limit = req.provider === "openai" ? "max_completion_tokens" : "max_tokens";
      const r = await post(`${base}/chat/completions`, { authorization: `Bearer ${req.apiKey}` }, { model: req.model, messages: [{ role: "system", content: req.system }, ...req.messages], [limit]: MAX_TOKENS });
      if (!r.ok) return fail(r.status);
      const j = (await r.json()) as Json;
      text = j.choices?.[0]?.message?.content ?? "";
    }
    text = String(text).trim();
    return text ? { ok: true, text } : { ok: false, error: "empty" };
  } catch (e) {
    console.error("AI provider call failed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "down" };
  }
}
