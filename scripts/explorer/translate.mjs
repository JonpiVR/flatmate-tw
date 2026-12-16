// Translator agent: English title + short English summary of a room post, so English users can read it.
// It also says what is for rent (whole flat, room, shared room) and how many bedrooms, with the post's own words as
// proof: the judge (judge.mjs) uses that call when the words really stand in the post, and its keywords otherwise.
// Needs the AI key (AI_API_KEY + AI_BASE_URL); without it the page shows the Chinese title with a note.
// It only translates what the post says – it must not add facts.
import { AI_ENABLED, PHONE_RE, chatJson } from "./lib.mjs";

export const TRANSLATE_SYSTEM = `You translate one Taiwanese room-rental post (Traditional Chinese) for English-speaking students.
Return JSON: {"titleEn": string, "summaryEn": string, "offer": {"type": string|null, "bedrooms": number|null, "quote": string|null}}.
- titleEn: natural English version of the post title, max 90 characters. Keep place names in pinyin (e.g. Linkou, Guishan, Zhongshan).
- summaryEn: 2–4 short sentences: what the room is, rent and deposit, what is included, house rules, who it suits.
  Only what the post states. Never add facts, never guess, never include phone numbers, LINE ids or the exact address.
- offer.type: what is for rent.
  "whole_flat" – the whole apartment or house goes to one tenant or group, even if the post never says 整層
    (e.g. a "三房兩廳" or "3房2廳" apartment for one monthly rent, with no single room offered on its own);
  "room" – one room with its own bathroom (套房); "shared_room" – one room, bathroom shared (雅房).
  A flat whose rooms are let one by one is rooms, not a whole flat. null if the post doesn't make it clear.
- offer.bedrooms: bedrooms of the whole apartment if the post states them, else null.
- offer.quote: the shortest words copied exactly from the post or its title, in Chinese and unchanged, that show the
  type (e.g. "三房兩廳", "整層出租", "雅房"). null when type is null.`;

export async function translate(listing) {
  if (!AI_ENABLED) return listing;
  const text = (listing.postText ?? "").replace(PHONE_RE, "[phone]").slice(0, 4000);
  const ai = await chatJson(TRANSLATE_SYSTEM, `Title: ${listing.title}\n\nPost:\n${text}`);
  if (typeof ai?.titleEn === "string" && ai.titleEn.trim()) listing.titleEn = ai.titleEn.trim().slice(0, 140);
  if (typeof ai?.summaryEn === "string" && ai.summaryEn.trim()) listing.summaryEn = ai.summaryEn.trim().slice(0, 800);
  const o = ai?.offer;
  if (o && typeof o === "object") listing.aiOffer = { offerType: o.type ?? null, bedrooms: o.bedrooms ?? null, quote: typeof o.quote === "string" ? o.quote.slice(0, 60) : null };
  return listing;
}
