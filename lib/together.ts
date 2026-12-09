/**
 * Together AI client. Server-side only. Raw fetch, OpenAI-compatible SSE.
 *
 * Things learned the hard way, kept on purpose:
 * 1. A named User-Agent. Together's WAF has 403'd the default undici agent.
 * 2. stream_options.include_usage, so the cost receipt is real, not a guess.
 * 3. Errors come back as JSON: surface error.message, not the raw body.
 * 4. enable_thinking:false keeps reasoners from spending the budget thinking.
 *    Verified per model on 2026-10-08 with the full sample article (11k tokens).
 */

export const TOGETHER_URL = process.env.GLM_BASE_URL
  ? `${process.env.GLM_BASE_URL.replace(/\/$/, "")}/chat/completions`
  : "https://api.together.xyz/v1/chat/completions";
export const APP_UA = "Gloss/0.1";

import { MODELS, costFor, type ModelEntry, type ModelKey, type StreamEvent, type Usage } from "./models";

export { MODELS, DEFAULT_MODEL, isModelKey, costFor } from "./models";
export type { ModelKey, StreamEvent, Usage } from "./models";

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; content: string; tool_call_id: string };

type Chunk = {
  choices?: { delta?: { content?: string; reasoning_content?: string; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  };
};

function contentText(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value.map(part => {
    if (typeof part === "string") return part;
    if (!part || typeof part !== "object") return "";
    const item = part as { text?: unknown; content?: unknown };
    return typeof item.text === "string" ? item.text : typeof item.content === "string" ? item.content : "";
  }).join("");
}

function extractJSONObject(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  try { return JSON.parse(trimmed); } catch { /* provider may prepend reasoning or a short fence */ }
  const start = trimmed.indexOf("{");
  if (start < 0) throw new Error("missing JSON object");
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let i = start; i < trimmed.length; i++) {
    const char = trimmed[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return JSON.parse(trimmed.slice(start, i + 1));
  }
  throw new Error("incomplete JSON object");
}

function errorMessage(status: number, body: string): string {
  let msg = body.slice(0, 280);
  try {
    const j = JSON.parse(body) as { error?: { message?: string } | string; message?: string };
    if (typeof j.error === "string") msg = j.error;
    else if (j.error?.message) msg = j.error.message;
    else if (j.message) msg = j.message;
  } catch {
    /* not JSON */
  }
  if (status === 401) return "Together rejected that API key. Check it and try again.";
  if (status === 429) return "Together is rate limiting this key. Wait a moment, or use your own key.";
  return `Together API ${status}: ${msg}`;
}

export async function* streamChat(req: {
  messages: ChatMessage[];
  model: ModelKey;
  apiKey?: string;
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  /** Tools the model may call; a call ends the stream with a "tool" event instead of an answer. */
  tools?: readonly unknown[];
  /** "none" sends the tools (a conversation that already used one needs them) but asks for an answer. */
  toolChoice?: "auto" | "none";
}): AsyncGenerator<StreamEvent> {
  const model: ModelEntry = MODELS[req.model];
  const apiKey = req.apiKey?.trim() || process.env.TOGETHER_API_KEY;
  if (!apiKey) {
    yield { type: "error", text: "No Together API key. Set TOGETHER_API_KEY, or add your own key." };
    return;
  }

  yield { type: "meta", model: model.label };

  let res: Response;
  try {
    res = await fetch(TOGETHER_URL, {
      method: "POST",
      signal: req.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": APP_UA,
      },
      body: JSON.stringify({
        model: model.id,
        stream: true,
        stream_options: { include_usage: true },
        temperature: req.temperature ?? 0.4,
        max_tokens: req.maxTokens ?? 900,
        chat_template_kwargs: { enable_thinking: false },
        reasoning_effort: "low",
        messages: req.messages,
        ...(req.tools ? { tools: req.tools, tool_choice: req.toolChoice ?? "auto" } : {}),
      }),
    });
  } catch (e) {
    if (req.signal?.aborted) return;
    yield { type: "error", text: `Could not reach Together: ${String(e)}` };
    return;
  }

  if (!res.ok || !res.body) {
    yield { type: "error", text: errorMessage(res.status, await res.text().catch(() => "")) };
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawContent = false;
  let sawReasoning = false;
  // A tool call arrives in pieces, by index: its id and name once, its arguments in fragments.
  const calls: { id: string; name: string; args: string }[] = [];

  const finish = (): StreamEvent => {
    if (calls[0]?.name) return { type: "tool", id: calls[0].id || "call_0", name: calls[0].name, args: calls[0].args };
    return !sawContent && sawReasoning ? { type: "error", text: `${model.label} answered only in its reasoning. Try again.` } : { type: "done" };
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      const line = frame.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") {
        yield finish();
        return;
      }
      let chunk: Chunk;
      try {
        chunk = JSON.parse(payload);
      } catch {
        continue;
      }
      const delta = chunk.choices?.[0]?.delta;
      if (delta?.reasoning_content) sawReasoning = true;
      for (const tc of delta?.tool_calls ?? []) {
        const c = (calls[tc.index] ??= { id: "", name: "", args: "" });
        if (tc.id) c.id = tc.id;
        if (tc.function?.name) c.name += tc.function.name;
        if (tc.function?.arguments) c.args += tc.function.arguments;
      }
      if (delta?.content) {
        sawContent = true;
        yield { type: "content", text: delta.content };
      }
      if (chunk.usage && typeof chunk.usage.completion_tokens === "number") {
        const pt = chunk.usage.prompt_tokens ?? 0;
        const cached = chunk.usage.prompt_tokens_details?.cached_tokens ?? 0;
        const ct = chunk.usage.completion_tokens ?? 0;
        yield {
          type: "usage",
          usage: { promptTokens: pt, cachedTokens: cached, completionTokens: ct, costUsd: costFor(req.model, pt, cached, ct) },
        };
      }
    }
  }
  yield finish();
}

/** Non-streaming JSON completion, for structured output like the brief. */
export async function completeJSON<T>(req: {
  messages: ChatMessage[];
  model: ModelKey;
  apiKey?: string;
  maxTokens?: number;
  signal?: AbortSignal;
  /** Let the model reason before it answers, for checking a text against itself. Its thinking spends from maxTokens. */
  thinking?: boolean;
  /** Provider stop sequences: a second line of defence for transcript leaks. */
  stop?: string[];
  /** Streams the call and logs time-to-first-content vs total under this label. Without thinking, it also sends reasoning_effort:"low". */
  timing?: string;
}): Promise<{ ok: true; data: T; usage: Usage } | { ok: false; error: string }> {
  const model: ModelEntry = MODELS[req.model];
  const apiKey = req.apiKey?.trim() || process.env.TOGETHER_API_KEY;
  if (!apiKey) return { ok: false, error: "No Together API key. Set TOGETHER_API_KEY, or add your own key." };
  if (req.timing) return completeJSONStreamed<T>({ ...req, timing: req.timing }, apiKey, model);

  let res: Response;
  try {
    res = await fetch(TOGETHER_URL, {
      method: "POST",
      signal: req.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, "User-Agent": APP_UA },
      body: JSON.stringify({
        model: model.id,
        temperature: 0.3,
        max_tokens: req.maxTokens ?? 1400,
        chat_template_kwargs: { enable_thinking: Boolean(req.thinking) },
        response_format: { type: "json_object" },
        ...(req.stop?.length ? { stop: req.stop } : {}),
        messages: req.messages,
      }),
    });
  } catch (e) {
    return { ok: false, error: `Could not reach Together: ${String(e)}` };
  }
  const body = await res.text();
  if (!res.ok) return { ok: false, error: errorMessage(res.status, body) };

  try {
    const j = JSON.parse(body) as {
      choices?: { message?: { content?: unknown } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
    };
    const raw = contentText(j.choices?.[0]?.message?.content);
    const data = extractJSONObject(raw) as T;
    const pt = j.usage?.prompt_tokens ?? 0;
    const cached = j.usage?.prompt_tokens_details?.cached_tokens ?? 0;
    const ct = j.usage?.completion_tokens ?? 0;
    return { ok: true, data, usage: { promptTokens: pt, cachedTokens: cached, completionTokens: ct, costUsd: costFor(req.model, pt, cached, ct) } };
  } catch {
    return { ok: false, error: "The model returned something that was not valid JSON. Try again." };
  }
}

/**
 * The streamed JSON completion. Same contract as completeJSON, but it records
 * when the first content token arrives (TTFT) separately from the total, so a
 * slow writer shows whether the wait is the model starting or the model talking.
 */
async function completeJSONStreamed<T>(
  req: { messages: ChatMessage[]; model: ModelKey; maxTokens?: number; signal?: AbortSignal; thinking?: boolean; stop?: string[]; timing: string },
  apiKey: string,
  model: ModelEntry,
): Promise<{ ok: true; data: T; usage: Usage } | { ok: false; error: string }> {
  const started = Date.now();
  let firstContentMs: number | null = null;
  let firstReasoningMs: number | null = null;
  let content = "";
  let usage: Chunk["usage"];
  const log = (extra: Record<string, unknown>) =>
    console.info("writer timing", JSON.stringify({ label: req.timing, model: model.id, totalMs: Date.now() - started, ttftMs: firstContentMs, reasoningFirstMs: firstReasoningMs, contentChars: content.length, ...extra }));

  let res: Response;
  try {
    res = await fetch(TOGETHER_URL, {
      method: "POST",
      signal: req.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, "User-Agent": APP_UA },
      body: JSON.stringify({
        model: model.id,
        stream: true,
        stream_options: { include_usage: true },
        temperature: 0.3,
        max_tokens: req.maxTokens ?? 1400,
        chat_template_kwargs: { enable_thinking: Boolean(req.thinking) },
        // GLM ignores enable_thinking alone (see streamChat). Without this a call that did not ask
        // for thinking spends its whole max_tokens budget reasoning and returns no content. A call
        // that asks for thinking (the brief's figure check) keeps its reasoning depth.
        ...(req.thinking ? {} : { reasoning_effort: "low" }),
        response_format: { type: "json_object" },
        ...(req.stop?.length ? { stop: req.stop } : {}),
        messages: req.messages,
      }),
    });
  } catch (e) {
    log({ failed: "connect", aborted: Boolean(req.signal?.aborted) });
    return { ok: false, error: req.signal?.aborted ? "The writer timed out." : `Could not reach Together: ${String(e)}` };
  }
  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => "");
    log({ failed: `http ${res.status}` });
    return { ok: false, error: errorMessage(res.status, body) };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        const line = frame.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") continue;
        let chunk: Chunk;
        try { chunk = JSON.parse(payload); } catch { continue; }
        const delta = chunk.choices?.[0]?.delta;
        if (delta?.reasoning_content && firstReasoningMs === null) firstReasoningMs = Date.now() - started;
        const text = contentText(delta?.content);
        if (text) {
          if (firstContentMs === null) firstContentMs = Date.now() - started;
          content += text;
        }
        if (chunk.usage) usage = chunk.usage;
      }
    }
  } catch (e) {
    const aborted = Boolean(req.signal?.aborted);
    log({ failed: aborted ? "timeout" : "stream", aborted, error: String(e).slice(0, 120) });
    return { ok: false, error: aborted ? "The writer timed out." : `Could not read Together's stream: ${String(e)}` };
  }
  log({ failed: null });

  let data: T;
  try {
    data = extractJSONObject(content) as T;
  } catch {
    return { ok: false, error: "The model returned something that was not valid JSON. Try again." };
  }
  const pt = usage?.prompt_tokens ?? 0;
  const cached = usage?.prompt_tokens_details?.cached_tokens ?? 0;
  const ct = usage?.completion_tokens ?? 0;
  return { ok: true, data, usage: { promptTokens: pt, cachedTokens: cached, completionTokens: ct, costUsd: costFor(req.model, pt, cached, ct) } };
}
