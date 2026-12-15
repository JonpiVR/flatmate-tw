// Fetcher agent: reads one post and turns it into listing JSON.
// With the LLM (AI_API_KEY + AI_BASE_URL) it reads free text; without it, it parses PTT's 欄位：值 template.
// Every field it fills must come with "evidence": the exact words from the post, so the checker can verify it.
// Anything the post does not state stays null and is listed in `unknown`.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { politeFetch, decodeHtml, hash, chatJson, AI_ENABLED, PHONE_RE } from "./lib.mjs";
import { findLayout } from "./layout.mjs";

export const FIELDS = ["kind", "city", "district", "address", "rentMin", "rentMax", "depositMonths", "sizePing", "bedrooms", "livingRooms", "bathrooms", "floor", "minStay", "utilities", "equipment", "genderRule", "petsAllowed", "smokingAllowed", "cookingAllowed"];
// The fields the probe step cares about later; most posts never mention them.
export const LIFESTYLE_UNKNOWN = ["flatmates", "sleepSchedule", "cleanliness", "guests", "noise"];

export async function readPost(url) {
  const html = await politeFetch(url);
  const meta = [...html.matchAll(/<span class="article-meta-value">([^<]*)<\/span>/g)].map((m) => decodeHtml(m[1]));
  const start = html.indexOf('id="main-content"');
  let body = html.slice(start);
  body = body.replace(/<div class="article-metaline[^]*?<\/div>/g, "").replace(/<div class="push">[^]*?<\/div>/g, "");
  const cut = body.indexOf("※ 發信站");
  body = decodeHtml((cut > 0 ? body.slice(0, cut) : body).replace(/^[^>]*>/, ""))
    .replace(/\n--\s*$/, "")
    .trim();
  const images = [...new Set(
    [...body.matchAll(/https?:\/\/(?:i\.)?imgur\.com\/([A-Za-z0-9]{5,8})(\.(?:jpe?g|png|webp))?/g)].map((m) => `https://i.imgur.com/${m[1]}${m[2] ?? ".jpg"}`),
  )];
  return { url, author: meta[0] ?? null, board: meta[1] ?? null, title: meta[2] ?? "", postedAt: meta[3] ?? null, text: body, images };
}

// ---------- rule-based reader (no AI) ----------
const ZH_NUM = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6 };

function moneyValues(s) {
  return [...s.replace(/,/g, "").matchAll(/(\d+(?:\.\d+)?)\s*(萬|k|K)?/g)]
    .map((m) => Math.round(Number(m[1]) * (m[2] === "萬" ? 10000 : m[2] ? 1000 : 1)))
    .filter((n) => n >= 1000 && n <= 200000);
}

export function ruleExtract(post) {
  const out = {};
  const ev = {};
  const set = (k, v, e) => {
    if (v !== null && v !== undefined && v !== "") { out[k] = v; ev[k] = e; }
  };
  const tm = post.title.match(/\[([^/\]]+)\/([^/\]]+)\/([^\]]+)\]/);
  if (tm) {
    set("genderRule", { 無: "any", 女: "female", 男: "male" }[tm[1].trim()] ?? null, tm[0]);
    set("city", tm[2].trim(), tm[0]);
    set("district", tm[3].trim(), tm[0]);
  }
  for (const line of post.text.split("\n")) {
    // "租金：9800", "租金: 9800" or "【租金(月)】9800"
    const m = line.match(/^\s*([^：:【】]{1,12})\s*[：:]\s*(.+)$/) ?? line.match(/^\s*【([^】]{1,12})】\s*(.+)$/);
    if (!m) continue;
    const key = m[1].replace(/\s/g, ""), val = m[2].trim(), e = line.trim();
    if (/租金/.test(key) || (/費用/.test(key) && /租/.test(val))) {
      const nums = moneyValues(val);
      if (nums.length) { set("rentMin", Math.min(...nums), e); set("rentMax", Math.max(...nums), e); }
      const inc = val.match(/[（(]([^）)]*包含[^）)]*)[）)]/);
      if (inc) set("utilities", inc[1], e);
    } else if (/押金/.test(key)) {
      const mm = val.match(/([一二兩三四五六\d])\s*個?月/);
      if (mm) set("depositMonths", ZH_NUM[mm[1]] ?? Number(mm[1]), e);
    } else if (/坪數/.test(key) || (/大小/.test(key) && /坪/.test(val))) {
      const n = val.match(/\d+(?:\.\d+)?/);
      if (n) set("sizePing", Number(n[0]), e);
    } else if (/類型/.test(key)) set("kind", val, e);
    else if (/房屋地點|地址|地點/.test(key)) set("address", val, e);
    else if (/樓層/.test(key) && !/電梯/.test(key)) set("floor", val, e);
    else if (/租期/.test(key)) set("minStay", val, e);
    else if (/設備/.test(key)) set("equipment", val.split(/[、,，]/).map((x) => x.trim()).filter(Boolean), e);
    else if (/寵物/.test(key)) set("petsAllowed", /不可|禁止|不行|no/i.test(val) ? false : /可|ok|yes/i.test(val) ? true : null, e);
    else if (/抽菸|吸菸|菸/.test(key)) set("smokingAllowed", /不可|禁止|不行|no/i.test(val) ? false : /可|yes/i.test(val) ? true : null, e);
    else if (/開伙|煮/.test(key)) set("cookingAllowed", /不可|禁止|不行|no/i.test(val) ? false : /可|yes/i.test(val) ? true : null, e);
  }
  // layout can stand anywhere ("格局：3房2廳1衛", or "三房兩廳" in the title or a sentence)
  const lay = findLayout(`${post.title}\n${post.text}`);
  if (lay) for (const k of ["bedrooms", "livingRooms", "bathrooms"]) set(k, lay[k], lay.evidence);
  return { fields: out, evidence: ev };
}

// ---------- LLM reader ----------
export const SYSTEM = `You read one rental post from PTT (Taiwan, Traditional Chinese) and fill a JSON record.
Rules:
- Use ONLY what the post states. If a field is not stated, use null. Never guess.
- For every non-null field, add evidence[field] = the exact substring of the post you took it from (copy it character for character).
- rentMin/rentMax: NT$ per month as integers (a single price: both the same). 1.2萬 = 12000.
- sizePing: a number (a range like 10~12: the smaller one). Numbers are JSON numbers, never text.
- depositMonths: number of months of rent as deposit, if stated that way.
- bedrooms, livingRooms, bathrooms: integers from the layout of the WHOLE apartment, as in 格局 or "3房2廳1衛" / "三房兩廳一衛" (房 = bedrooms, 廳 = living rooms, 衛/衛浴 = bathrooms), also when only one room in it is for rent. Evidence = the layout words, e.g. "3房2廳1衛". "雅房", "套房" or "1間" alone are NOT a layout: use null.
- genderRule: "any" | "female" | "male" | null. petsAllowed/smokingAllowed/cookingAllowed: true | false | null.
- flatmates: a short English description of the PEOPLE who already live there, or null.
- sleepSchedule, cleanliness, guests, noise: only what the post says about how the PEOPLE living there behave (e.g. "we go to bed early", "guests rarely"), in short English. A quiet street, soundproof windows or a clean building are NOT about the people: use null.
- titleEn: a short, natural English translation of the TITLE (no evidence needed for this one).
- Before answering, go through EVERY field once more and look for it in the whole post (title, template lines, free text).
- notInPost: the fields you looked for and the post really does not state.
- complete: true only if every field is either filled with evidence or listed in notInPost.
Answer as JSON: {"fields": {"titleEn": …, ${[...FIELDS, ...LIFESTYLE_UNKNOWN].map((f) => `"${f}": …`).join(", ")}}, "evidence": {"field": "quote"}, "notInPost": ["field", …], "complete": true|false}`;

export function userPrompt(post, feedback, previous = null) {
  const text = post.text.replace(PHONE_RE, "[phone]"); // contact details never go to the model
  const prev = previous ? `\n\nYOUR LAST ANSWER:\n${JSON.stringify(previous).slice(0, 4000)}` : "";
  return `TITLE: ${post.title}\nPOST:\n${text.slice(0, 6000)}${prev}${feedback ? `\n\nYOUR LAST ANSWER HAD THESE PROBLEMS, fix them and answer with the whole record again:\n- ${feedback.join("\n- ")}` : ""}`;
}

/** Turns a raw model answer into fields + evidence (also used to replay answers from other models in tests). */
export function fromAnswer(ai) {
  if (!ai?.fields) return null;
  const fields = {}, evidence = {};
  for (const [k, v] of Object.entries(ai.fields)) {
    if (v !== null && v !== undefined && v !== "") { fields[k] = v; evidence[k] = ai.evidence?.[k] ?? null; }
  }
  const notInPost = Array.isArray(ai.notInPost) ? ai.notInPost.filter((f) => typeof f === "string") : [];
  return { fields, evidence, complete: ai.complete === true, notInPost };
}


async function llmExtract(post, feedback) {
  return fromAnswer(await chatJson(SYSTEM, userPrompt(post, feedback)));
}

/** `answer`: a ready model answer (tests); otherwise the LLM if configured, else the rule reader. */
export async function extract(post, feedback = null, answer = undefined) {
  const llm = answer !== undefined ? fromAnswer(answer) : AI_ENABLED ? await llmExtract(post, feedback) : null;
  const res = llm ?? ruleExtract(post);
  const contact = { phones: [...new Set(post.text.match(PHONE_RE) ?? [])], line: post.text.match(/line\s*(?:id)?\s*[：:]\s*([\w.@-]+)/i)?.[1] ?? null };
  return {
    id: hash(post.url),
    source: { site: "ptt", board: post.board, url: post.url, author: post.author, postedAt: post.postedAt },
    title: post.title,
    titleEn: typeof res.fields.titleEn === "string" ? res.fields.titleEn.slice(0, 160) : null,
    ...Object.fromEntries([...FIELDS, ...LIFESTYLE_UNKNOWN].map((f) => [f, res.fields[f] ?? null])),
    contact,
    evidence: res.evidence,
    unknown: [...FIELDS, ...LIFESTYLE_UNKNOWN].filter((f) => res.fields[f] === undefined),
    photos: [],
    extractedBy: llm ? "llm" : "rules",
    selfCheck: llm ? { complete: llm.complete, notInPost: llm.notInPost } : null, // the model's own "I have everything"
    textHash: hash(post.text),
    fetchedAt: new Date().toISOString(),
  };
}

/** Saves up to `max` photos linked in the post (imgur). Posts without photos get none: no screenshot tool yet. */
export async function savePhotos(listing, post, dir, max = 4) {
  for (const [i, src] of post.images.slice(0, max).entries()) {
    try {
      const { buf, type } = await politeFetch(src, { binary: true });
      if (!type.startsWith("image/") || buf.length > 8_000_000) continue;
      const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
      mkdirSync(join(dir, listing.id), { recursive: true });
      const file = join(dir, listing.id, `${i}.${ext}`);
      writeFileSync(file, buf);
      listing.photos.push({ src, file });
    } catch (e) {
      console.error(`  photo skipped: ${e.message}`);
    }
  }
}
