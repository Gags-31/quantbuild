export type AiProviderName = "openai" | "gemini" | "ollama" | "heuristic";

export interface AiConfig {
  provider: AiProviderName;
  model: string;
  configured: boolean;
  label: string;
}

export function getAiConfig(): AiConfig {
  const provider = (process.env.AI_PROVIDER || "heuristic").toLowerCase() as AiProviderName;
  if (provider === "openai" && process.env.OPENAI_API_KEY) {
    return { provider, model: process.env.OPENAI_MODEL || "gpt-4o-mini", configured: true, label: `OpenAI (${process.env.OPENAI_MODEL || "gpt-4o-mini"})` };
  }
  if (provider === "gemini" && process.env.GEMINI_API_KEY) {
    return { provider, model: process.env.GEMINI_MODEL || "gemini-1.5-flash", configured: true, label: `Gemini (${process.env.GEMINI_MODEL || "gemini-1.5-flash"})` };
  }
  if (provider === "ollama") {
    return { provider, model: process.env.OLLAMA_MODEL || "llama3.1", configured: true, label: `Ollama (${process.env.OLLAMA_MODEL || "llama3.1"})` };
  }
  // fallback to heuristic if selected provider not configured
  if (provider !== "heuristic") {
    return { provider: "heuristic", model: "grounded-heuristic-v1", configured: false, label: `Grounded offline mode (${provider} not configured)` };
  }
  return { provider: "heuristic", model: "grounded-heuristic-v1", configured: false, label: "Grounded offline mode (no LLM API key configured)" };
}

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function generateText(messages: ChatTurn[], opts?: { temperature?: number; maxTokens?: number; json?: boolean }): Promise<{ text: string; provider: AiConfig }> {
  const config = getAiConfig();
  const temperature = opts?.temperature ?? 0.4;
  const maxTokens = opts?.maxTokens ?? 1800;

  if (config.provider === "openai") {
    const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature,
        max_tokens: maxTokens,
        ...(opts?.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`OpenAI API error (${res.status}): ${err.slice(0, 300)}`);
    }
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content?.trim() || "";
    return { text, provider: config };
  }

  if (config.provider === "gemini") {
    const model = config.model;
    const key = process.env.GEMINI_API_KEY;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key || "")}`;
    const system = messages.find((m) => m.role === "system")?.content || "";
    const contents = messages.filter((m) => m.role !== "system").map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: system ? { parts: [{ text: system }] } : undefined,
        contents,
        generationConfig: { temperature, maxOutputTokens: maxTokens },
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${err.slice(0, 300)}`);
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("\n").trim() || "";
    return { text, provider: config };
  }

  if (config.provider === "ollama") {
    const base = (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/$/, "");
    const res = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.model,
        messages,
        stream: false,
        options: { temperature, num_predict: maxTokens },
      }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Ollama error (${res.status}): ${err.slice(0, 300)}. Is Ollama running?`);
    }
    const data = await res.json();
    const text = data.message?.content?.trim() || "";
    return { text, provider: config };
  }

  // Heuristic mode: no external call. The caller should use grounded generators instead.
  // Return a clear marker so callers can fall back to heuristic generation.
  return { text: "__HEURISTIC_MODE__", provider: config };
}

export function isHeuristic(provider: AiConfig): boolean {
  return provider.provider === "heuristic" || !provider.configured;
}

export function systemPromptBase() {
  return `You are StudSmartDude, an academic study assistant for VTU (Visvesvaraya Technological University) engineering students.
Rules:
- Ground answers in the provided source material. Do not invent facts not supported by the source.
- If the source lacks information, say so clearly.
- Use clear, exam-ready structure with headings/bullets.
- Use VTU exam terminology when appropriate (Module, marks, define/explain/derive/illustrate).
- Be concise but complete. Prefer simple language.
- Never claim guaranteed exam predictions. Label predictions as AI-generated practice questions based on the provided material.`;
}
