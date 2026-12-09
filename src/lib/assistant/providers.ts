/** The model providers a shop can choose (the same line-up as BRELA Desk). Safe to import in the browser: no secrets. */
export const PROVIDERS = {
  anthropic: { label: "Anthropic (Claude)", api: "anthropic", base: "https://api.anthropic.com", models: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"] },
  openai: { label: "OpenAI", api: "openai", base: "https://api.openai.com/v1", models: ["gpt-5-mini", "gpt-5"] },
  google: { label: "Google (Gemini)", api: "gemini", base: "https://generativelanguage.googleapis.com/v1beta", models: ["gemini-2.5-flash", "gemini-2.5-pro"] },
  xai: { label: "xAI (Grok)", api: "openai", base: "https://api.x.ai/v1", models: ["grok-4"] },
  mistral: { label: "Mistral AI", api: "openai", base: "https://api.mistral.ai/v1", models: ["mistral-small-latest", "mistral-medium-latest", "mistral-large-latest"] },
  kimi: { label: "Moonshot (Kimi)", api: "openai", base: "https://api.moonshot.ai/v1", models: ["kimi-k2.5", "kimi-latest"] },
  deepseek: { label: "DeepSeek", api: "openai", base: "https://api.deepseek.com", models: ["deepseek-chat", "deepseek-reasoner"] },
  openrouter: { label: "OpenRouter", api: "openai", base: "https://openrouter.ai/api/v1", models: ["openrouter/auto"] },
} as const;

export type ProviderId = keyof typeof PROVIDERS;
export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];
export const isProvider = (v: unknown): v is ProviderId => typeof v === "string" && Object.prototype.hasOwnProperty.call(PROVIDERS, v);
