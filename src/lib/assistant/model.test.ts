import { describe, expect, it, vi } from "vitest";
import { callModel, type LlmRequest } from "./llm";
import { createMasker, mentioned } from "./mask";
import { PROVIDER_IDS, PROVIDERS } from "./providers";

describe("masking before text leaves the server", () => {
  const names = ["Asha Mwakyusa", "Juma Ali"];

  it("hides full names, name parts, phone numbers and emails, and restores names", () => {
    const m = createMasker(names);
    const out = m.mask("How much did asha mwakyusa and Juma deliver? 0712 345 678, +255712345678, a@b.co.tz");
    expect(out).not.toMatch(/asha|mwakyusa|juma|712|a@b/i);
    expect(out).toContain("FARMER_1");
    expect(m.unmask(out)).toContain("asha mwakyusa");
  });

  it("leaves dates, small figures and words that only contain a name", () => {
    const text = "On 2026-12-08 was 1500 litres of Alizeti";
    expect(createMasker(names).mask(text)).toBe(text);
  });

  it("finds the farmers a question names", () => {
    const farmers = names.map((fullName) => ({ fullName }));
    expect(mentioned("lita za Asha mwezi huu?", farmers)).toEqual([farmers[0]]);
    expect(mentioned("total litres?", farmers)).toEqual([]);
  });
});

describe("provider calls", () => {
  const req = (provider: LlmRequest["provider"]): LlmRequest => ({ provider, model: "m", apiKey: "secret-key", system: "s", messages: [{ role: "user", content: "q" }] });
  const reply: Record<string, unknown> = {
    anthropic: { content: [{ type: "text", text: "hi" }] },
    gemini: { candidates: [{ content: { parts: [{ text: "hi" }] } }] },
    openai: { choices: [{ message: { content: "hi" } }] },
  };

  it.each(PROVIDER_IDS)("%s: sends the key in a header only and reads the answer", async (p) => {
    const fetcher = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(JSON.stringify(reply[PROVIDERS[p].api]), { status: 200 }));
    expect(await callModel(req(p), fetcher as typeof fetch)).toEqual({ ok: true, text: "hi" });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url).startsWith(PROVIDERS[p].base)).toBe(true);
    expect(String(url) + String(init?.body)).not.toContain("secret-key");
  });

  it.each([[401, "key"], [404, "model"], [429, "quota"], [500, "down"]])("turns status %i into %s", async (status, error) => {
    expect(await callModel(req("openai"), (async () => new Response("{}", { status })) as typeof fetch)).toEqual({ ok: false, error });
  });
});
