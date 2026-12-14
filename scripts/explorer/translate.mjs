// Translator agent: English title + short English summary of a room post, so English users can read it.
// Needs the AI key (AI_API_KEY + AI_BASE_URL); without it the page shows the Chinese title with a note.
// It only translates what the post says – it must not add facts.
import { AI_ENABLED, PHONE_RE, chatJson } from "./lib.mjs";

export const TRANSLATE_SYSTEM = `You translate one Taiwanese room-rental post (Traditional Chinese) for English-speaking students.
Return JSON: {"titleEn": string, "summaryEn": string}.
- titleEn: natural English version of the post title, max 90 characters. Keep place names in pinyin (e.g. Linkou, Guishan, Zhongshan).
- summaryEn: 2–4 short sentences: what the room is, rent and deposit, what is included, house rules, who it suits.
  Only what the post states. Never add facts, never guess, never include phone numbers, LINE ids or the exact address.`;

export async function translate(listing) {
  if (!AI_ENABLED) return listing;
  const text = (listing.postText ?? "").replace(PHONE_RE, "[phone]").slice(0, 4000);
  const ai = await chatJson(TRANSLATE_SYSTEM, `Title: ${listing.title}\n\nPost:\n${text}`);
  if (typeof ai?.titleEn === "string" && ai.titleEn.trim()) listing.titleEn = ai.titleEn.trim().slice(0, 140);
  if (typeof ai?.summaryEn === "string" && ai.summaryEn.trim()) listing.summaryEn = ai.summaryEn.trim().slice(0, 800);
  return listing;
}
