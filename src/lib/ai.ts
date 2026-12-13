import "server-only";

// Minimal client for an OpenAI-compatible chat API (e.g. the CGU university gateway).
// The gateway sometimes answers with empty content, so we retry a few times.

export const AI_ENABLED = !!(process.env.AI_API_KEY && process.env.AI_BASE_URL);

export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

/** `user` can be text or text + images (for vision models). */
export async function chatJson<T>(system: string, user: string | ContentPart[], opts: { timeoutMs?: number; retries?: number } = {}): Promise<T | null> {
  if (!AI_ENABLED) return null;
  const { timeoutMs = 60_000, retries = 2 } = opts;
  const url = `${process.env.AI_BASE_URL!.replace(/\/$/, "")}/chat/completions`;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.AI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: process.env.AI_MODEL || "gpt-6-luna",
          reasoning_effort: "low",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        console.error("ai: http", res.status);
        if (res.status < 500 && res.status !== 429) return null;
        continue;
      }
      const data = (await res.json()) as { choices?: { finish_reason?: string; message?: { content?: string } }[] };
      const content = data.choices?.[0]?.message?.content?.trim();
      if (!content) {
        console.error("ai: empty answer, finish_reason", data.choices?.[0]?.finish_reason ?? "none");
        continue; // retry
      }
      return JSON.parse(content) as T;
    } catch (e) {
      console.error("ai: attempt failed", (e as Error).name);
    }
  }
  return null;
}
