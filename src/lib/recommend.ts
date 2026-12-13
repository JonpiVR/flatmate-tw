import "server-only";
import { notRisky } from "./trust";
import { createHash } from "node:crypto";
import type { Prisma, Profile, User } from "@prisma/client";
import { db } from "./db";
import { chatJson, AI_ENABLED } from "./ai";
import { buildWhere, listingCardInclude, listingCompat, type ListingCardData } from "./listings";
import { compatibility, type CompatResult } from "./compat";
import { districtById } from "./districts";
import { stationById } from "./mrt";
import { hiddenUserIds } from "./blocks";

// The AI never sees the whole market: listings are filtered (districts, budget, date), conflicts removed,
// ranked by the deterministic compatibility score, and only the best MAX_CANDIDATES are sent.
export const MAX_CANDIDATES = 6;
export const MAX_PICKS = 3;
const DAILY_AI_LIMIT = 15;
const CACHE_HOURS = 24;

export type RecFilters = { districts: string[]; min?: number; max: number; from?: string; wishes?: string };

export type RecPick = {
  id: string;
  headline: string;
  why: string[];
  discuss: string | null;
  firstMessage: string | null;
  score: number | null;
};
export type RecResult = {
  status: "ok" | "fallback" | "none" | "limit";
  total: number; // listings matching the filters (after conflicts were removed)
  compared: number; // how many were sent to / considered by the AI
  summary: string | null;
  tip: string | null;
  picks: RecPick[];
};

type AiAnswer = {
  summary?: string;
  tip?: string;
  picks?: { id?: string; headline?: string; why?: string[]; discuss?: string; firstMessage?: string }[];
};

const BUCKET: Record<string, string> = { u20: "under 20", "20_24": "20-24", "25_29": "25-29", "30_34": "30-34", "35_39": "35-39", "40p": "40+" };

export function lifestyle(p: Profile | null | undefined) {
  if (!p) return "no profile";
  const parts = [
    p.birthYearRange && `age ${BUCKET[p.birthYearRange] ?? p.birthYearRange}`,
    p.occupation && `occupation: ${p.occupation}`,
    p.school && `school: ${p.school}`,
    p.languages.length && `languages: ${p.languages.join("/")}`,
    p.sleepSchedule && `sleep: ${p.sleepSchedule}`,
    p.cleanliness && `tidiness ${p.cleanliness}/5`,
    p.cooking && `cooks at home: ${p.cooking}`,
    p.guests && `guests: ${p.guests}`,
    p.noise && `atmosphere: ${p.noise}`,
    p.wfh && `works from home: ${p.wfh}`,
    p.smoking && `smoking: ${p.smoking}`,
    p.pets && `pets: ${p.pets}`,
    p.bio && `about: "${p.bio.slice(0, 200).replace(/\s+/g, " ")}"`,
  ];
  return parts.filter(Boolean).join("; ");
}

export function describeListing(alias: string, l: ListingCardData, c: CompatResult | null, ownerId: string) {
  const mates = l.flatmates
    .map((f, i) => {
      if (f.user) return `  - flatmate ${i + 1}${f.userId === ownerId ? " (posted the listing)" : ""}: ${lifestyle(f.user.profile)}`;
      return `  - flatmate ${i + 1}: ${f.age ? `age ${f.age}; ` : ""}${f.description ?? "no details"}`;
    })
    .join("\n");
  const station = stationById(l.nearestMrt);
  const facts = [
    `rent NT$${l.rent}/month`,
    l.deposit && `deposit NT$${l.deposit}`,
    l.utilitiesNote && `utilities: ${l.utilitiesNote.slice(0, 80)}`,
    `district: ${districtById(l.district)?.en ?? l.district}`,
    station && `near MRT ${station.en}`,
    `available from ${l.availableFrom.toISOString().slice(0, 10)}`,
    l.minStayMonths && `min. stay ${l.minStayMonths} months`,
    l.furnished ? "furnished" : "unfurnished",
    l.sizePing && `${l.sizePing} ping`,
    `${l.flatmateCount + 1}-person flatshare`,
    l.sharedSpaces.length && `shared: ${l.sharedSpaces.join(", ")}`,
    l.languages.length && `languages at home: ${l.languages.join("/")}`,
    `household registration possible: ${l.canRegister ? "yes" : "no"}`,
    `rent tax-deductible: ${l.canTaxDeclare ? "yes" : "no"}`,
    `rent subsidy possible: ${l.canSubsidy ? "yes" : "no"}`,
    `contract: ${l.contractType}`,
  ].filter(Boolean);
  const score = c?.score ?? null;
  const details = c?.details.map((d) => `${d.attr} ${Math.round(d.match * 100)}%`).join(", ");
  return `[${alias}] "${l.title}"
facts: ${facts.join("; ")}
compatibility score: ${score ?? "unknown"}${details ? ` (${details})` : ""}
description: "${l.description.slice(0, 350).replace(/\s+/g, " ")}"
people living there:
${mates || "  (no information)"}`;
}

function systemPrompt(locale: string) {
  const lang = locale === "en" ? "English" : "Traditional Chinese as used in Taiwan (繁體中文)";
  return `You are the matching assistant of Flatmate, a platform for shared apartments in Taipei, Taiwan.
You get a room seeker's profile and wishes and a short list of rooms that already match their district and budget filters.
Pick the ${MAX_PICKS} best rooms for this person (fewer if fewer are given) and explain your choice.

Rules:
- Use ONLY the information given. Never invent facts about rooms or people. If something important is unknown, say so.
- The seeker's PROFILE (lifestyle answers) is the main basis: the first reason of every pick must compare the seeker's lifestyle with the people living there (sleep, tidiness, cooking, guests, noise, working from home, languages).
- The compatibility score is computed from those answers. Then weigh the optional wishes, the budget and the rental conditions.
- Never use gender, nationality, ethnicity, religion or appearance as a reason. Do not mention them.
- Be honest about trade-offs (e.g. different sleep schedules, no household registration).
- Don't mention names of people; say "the flatmates" or "the person who posted".
- Never write the room IDs (L1, L2, …) in any text field; refer to rooms by their area or MRT station instead.
- Write in ${lang}. Keep it short and friendly. Translate every value you mention (e.g. "moderate", "late") into that language; don't quote raw English keywords.${locale === "en" ? "" : " Call flatmates 室友."}

Answer as JSON:
{"summary": "1-2 sentences overall advice",
 "picks": [{"id": "L1", "headline": "max 60 characters", "why": ["2-3 short reasons"], "discuss": "one thing to clarify at the viewing", "firstMessage": "a friendly first message the seeker could send, max 2 sentences, in the language the household speaks"}],
 "tip": "optional: one short tip how to refine the search, or empty"}`;
}

export async function recommend(user: User, profile: Profile | null, f: RecFilters, locale: string): Promise<RecResult> {
  // ---------- candidates (no AI involved) ----------
  const hidden = await hiddenUserIds(user.id);
  const where: Prisma.ListingWhereInput = {
    AND: [
      buildWhere({ min: f.min ? String(f.min) : undefined, max: String(f.max), from: f.from }, null, hidden),
      f.districts.length ? { district: { in: f.districts } } : {},
      { ownerId: { not: user.id } },
      { flatmates: { none: { userId: user.id } } },
      notRisky, // suspicious listings (scam check) are never recommended
      // household gender rule: only if the seeker told us their gender
      profile?.gender === "female" || profile?.gender === "male" ? { householdGender: { in: ["any", profile.gender] } } : {},
    ],
  };
  const rows = await db.listing.findMany({ where, include: listingCardInclude, take: 200, orderBy: { createdAt: "desc" } });
  const seeker = { id: user.id, profile };
  const scored = rows
    .map((l) => ({ l, c: listingCompat(l, seeker) }))
    .filter((x) => !x.c?.conflicts.length)
    .sort((a, b) => (b.c?.score ?? -1) - (a.c?.score ?? -1));
  const total = scored.length;
  if (!total) return { status: "none", total: 0, compared: 0, summary: null, tip: null, picks: [] };
  const top = scored.slice(0, MAX_CANDIDATES);

  const fallback = (status: RecResult["status"]): RecResult => ({
    status,
    total,
    compared: top.length,
    summary: null,
    tip: null,
    picks: top.slice(0, MAX_PICKS).map(({ l, c }) => ({ id: l.id, headline: l.title, why: [], discuss: null, firstMessage: null, score: c?.score ?? null })),
  });
  if (!AI_ENABLED) return fallback("fallback");

  // ---------- cache + daily limit ----------
  const cacheKey = createHash("sha256")
    .update(JSON.stringify({ f, locale, p: profile && { ...profile, userId: undefined, lookingFor: undefined }, c: top.map(({ l }) => [l.id, l.updatedAt.getTime()]) }))
    .digest("hex");
  const cached = await db.aiRecommendation.findUnique({ where: { userId_cacheKey: { userId: user.id, cacheKey } } });
  if (cached && Date.now() - cached.createdAt.getTime() < CACHE_HOURS * 3600e3) return cached.result as unknown as RecResult;
  const today = await db.aiRecommendation.count({ where: { userId: user.id, usedAi: true, createdAt: { gt: new Date(Date.now() - 864e5) } } });
  if (today >= DAILY_AI_LIMIT) {
    console.error("recommend: daily AI limit reached for a user");
    return fallback("limit");
  }

  // ---------- ask the AI (anonymised: no names, contacts, addresses, genders) ----------
  const alias = new Map(top.map(({ l }, i) => [`L${i + 1}`, l]));
  const listingText = top.map(({ l, c }, i) => describeListing(`L${i + 1}`, l, c, l.ownerId)).join("\n\n");
  const seekerText = `SEEKER
profile: ${lifestyle(profile)}
budget: ${f.min ? `NT$${f.min}–` : "up to "}NT$${f.max}/month${f.from ? `; wants to move in by ${f.from}` : ""}
districts wanted: ${f.districts.length ? f.districts.map((d) => districtById(d)?.en ?? d).join(", ") : "any"}
wishes: ${f.wishes?.trim() ? `"${f.wishes.trim().slice(0, 300)}"` : "none given"}

ROOMS (${top.length} of ${total} matching, best by compatibility score)
${listingText}`;

  const ai = await chatJson<AiAnswer>(systemPrompt(locale), seekerText);
  // safety net: replace leftover IDs ("L2") with the pick number or the area
  const rank = new Map<string, number>();
  (ai?.picks ?? []).forEach((p) => {
    const id = p.id?.trim();
    if (id && alias.has(id) && !rank.has(id)) rank.set(id, rank.size + 1);
  });
  const deAlias = (s: string) =>
    s.replace(/\bL(\d{1,2})\b/g, (m) => {
      const r = rank.get(m);
      if (r) return locale === "en" ? `#${r}` : `第 ${r} 間`;
      const l = alias.get(m);
      return l ? (locale === "en" ? districtById(l.district)?.en ?? "" : districtById(l.district)?.zh ?? "") : m;
    });
  const clean = (s: unknown, max: number) => (typeof s === "string" && s.trim() ? deAlias(s.trim()).slice(0, max) : null);
  const seen = new Set<string>();
  const picks: RecPick[] = [];
  for (const p of ai?.picks ?? []) {
    const l = p.id ? alias.get(p.id.trim()) : undefined;
    if (!l || seen.has(l.id) || picks.length >= MAX_PICKS) continue;
    seen.add(l.id);
    picks.push({
      id: l.id,
      headline: clean(p.headline, 80) ?? l.title,
      why: (Array.isArray(p.why) ? p.why : []).map((w) => clean(w, 200)).filter((w): w is string => !!w).slice(0, 3),
      discuss: clean(p.discuss, 200),
      firstMessage: clean(p.firstMessage, 300),
      score: top.find((x) => x.l.id === l.id)?.c?.score ?? null,
    });
  }
  if (!picks.length) {
    console.error("recommend: no usable AI picks", ai ? `(answer had ${ai.picks?.length ?? 0} picks)` : "(no AI answer)");
    return fallback("fallback");
  }

  const result: RecResult = { status: "ok", total, compared: top.length, summary: clean(ai?.summary, 400), tip: clean(ai?.tip, 200), picks };
  await db.aiRecommendation.upsert({
    where: { userId_cacheKey: { userId: user.id, cacheKey } },
    create: { userId: user.id, cacheKey, result: result as unknown as Prisma.InputJsonValue },
    update: { result: result as unknown as Prisma.InputJsonValue, createdAt: new Date() },
  });
  return result;
}

/** Profile check: the recommendations only make sense with lifestyle answers. */
export function profileComplete(p: Profile | null) {
  if (!p) return false;
  const answered = [p.sleepSchedule, p.cleanliness, p.cooking, p.guests, p.noise, p.smoking].filter((v) => v !== null && v !== undefined).length;
  return answered >= 4;
}

// re-exported for the page (compatibility pill)
export { compatibility };
