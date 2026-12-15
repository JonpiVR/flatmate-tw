// Shared helpers for the explorer agents: polite fetching, text normalisation and the LLM client.
import { createHash } from "node:crypto";

try {
  process.loadEnvFile?.(); // reads .env if present (Node 21.7+); missing file is fine
} catch {}

export const UA = "FlatmateExplorer/0.1 (university student project; low volume)";
const MIN_DELAY_MS = Number(process.env.EXPLORER_MIN_DELAY_MS ?? 6000);
const JITTER_MS = (MIN_DELAY_MS * 2) / 3; // 6 s + up to 4 s

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One line per site: with several reading loops running at once, requests to a site still leave one by one,
// 6–10 s apart. Each caller takes the next slot; a slot starts only after the previous one plus the delay.
// Sites have separate lines, so a Flickr API call doesn't hold up PTT (and PTT still sees one request at a time).
const lines = new Map();
function nextSlot(host) {
  if (!lines.has(host)) lines.set(host, { line: Promise.resolve(), last: 0 });
  const h = lines.get(host);
  const slot = h.line.then(async () => {
    const wait = h.last + MIN_DELAY_MS + Math.random() * JITTER_MS - Date.now();
    if (wait > 0) await sleep(wait);
    h.last = Date.now();
  });
  h.line = slot.catch(() => {});
  return slot;
}

/** One request at a time per site, 6–10 s apart (also across parallel callers), backs off on 429/503. Never touches login or anti-bot pages. */
export async function politeFetch(url, { binary = false } = {}) {
  const host = new URL(url).host;
  for (let attempt = 0; attempt < 3; attempt++) {
    await nextSlot(host);
    const res = await fetch(url, { headers: { "User-Agent": UA, Cookie: "over18=1" }, signal: AbortSignal.timeout(30_000) });
    if (res.status === 429 || res.status === 503) {
      lines.get(host).last = Date.now() + 60_000 * (attempt + 1); // everyone in line backs off, not just this caller
      continue;
    }
    if (res.status === 403) throw new Error(`blocked (403) at ${url}: stopping, we do not get around blocks`);
    if (!res.ok) throw new Error(`HTTP ${res.status} at ${url}`);
    return binary ? { buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") ?? "" } : res.text();
  }
  throw new Error(`gave up after rate limiting at ${url}`);
}

export const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);

export function decodeHtml(s) {
  return s
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lsaquo;/g, "‹").replace(/&rsaquo;/g, "›").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}

/** For comparing text: drop whitespace, punctuation, URLs; unify full-width digits. */
export function normalize(s) {
  return s
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
    .replace(/[\s\p{P}\p{S}]/gu, "")
    .toLowerCase();
}

export const PHONE_RE = /(?:\+?886[-\s]?|0)9\d{2}[-\s]?\d{3}[-\s]?\d{3}/g;

// ---------- LLM (same gateway and env vars as src/lib/ai.ts) ----------
export const AI_ENABLED = !!(process.env.AI_API_KEY && process.env.AI_BASE_URL);

export async function chatJson(system, user, { retries = 2, timeoutMs = 90_000 } = {}) {
  if (!AI_ENABLED) return null;
  const url = `${process.env.AI_BASE_URL.replace(/\/$/, "")}/chat/completions`;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.AI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: process.env.AI_MODEL || "gpt-6-luna",
          reasoning_effort: "low",
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        console.error("  ai: http", res.status);
        if (res.status < 500 && res.status !== 429) return null;
        continue;
      }
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content?.trim();
      if (content) return JSON.parse(content);
    } catch (e) {
      console.error("  ai: attempt failed", e.name);
    }
  }
  return null;
}

/** Runs async tasks with at most `limit` at once. add() waits while the pool is full; drain() waits for all.
 *  A task that throws does not stop the others: its error lands in `errors`. */
export function taskPool(limit) {
  const running = new Set();
  const errors = [];
  return {
    errors,
    async add(fn) {
      while (running.size >= limit) await Promise.race(running);
      const t = Promise.resolve().then(fn).catch((e) => { errors.push(e); }).finally(() => running.delete(t));
      running.add(t);
    },
    drain: () => Promise.all(running),
  };
}

/** Lets only one caller at a time into `fn` (duplicate check + save, so two loops finishing together can't both save). */
export function serial() {
  let chain = Promise.resolve();
  return (fn) => {
    const p = chain.then(fn);
    chain = p.catch(() => {});
    return p;
  };
}
