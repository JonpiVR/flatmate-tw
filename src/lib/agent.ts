import "server-only";
import type { Profile, User } from "@prisma/client";
import { db } from "./db";
import { chatJson } from "./ai";
import { listingCardInclude, listingCompat, type ListingCardData } from "./listings";
import { describeListing, lifestyle } from "./recommend";
import { findRiskSignals } from "./risk-patterns";
import { districtName } from "./districts";

// Outreach agent (prototype). The agent writes to the household on the seeker's behalf, asks about the things
// that cause most flatmate conflicts and writes a candidate report. In this prototype the household is SIMULATED
// by a second LLM (clearly labelled in the UI) – no real person is contacted.

export const TOPICS = ["sleep", "cleanliness", "guests", "noise", "smoking", "pets", "bills"] as const;
export type Topic = (typeof TOPICS)[number];
export const MAX_QUESTIONS = 2; // agent messages after the first one

export type Turn = { role: "agent" | "tenant"; text: string; translation: string | null };
export type Scenario = "honest" | "scammer";

export type AgentReport = {
  fit: number;
  verdict: string;
  topics: { topic: Topic; household: string; status: "match" | "mismatch" | "unknown"; note: string }[];
  risks: string[];
  unknowns: string[];
  scam: { suspicious: boolean; reason: string | null; signals: string[] };
  nextStep: string;
  alternatives: { id: string; title: string; rent: number; district: string; score: number | null; kind: "nextBest" | "tradeOff" }[];
};

const langName = (locale: string) => (locale === "en" ? "English" : "Traditional Chinese as used in Taiwan (繁體中文)");

/** Language the household speaks: Chinese unless the listing says they don't. */
function householdLang(l: ListingCardData) {
  if (!l.languages.length || l.languages.includes("zh")) return "zh-TW";
  if (l.languages.includes("en")) return "en";
  return "zh-TW";
}

export async function loadListing(id: string) {
  return db.listing.findUnique({ where: { id }, include: listingCardInclude });
}

const transcriptText = (t: Turn[]) =>
  t.map((x) => `${x.role === "agent" ? "AGENT" : "HOUSEHOLD"}: ${x.text}`).join("\n");

type Msg = { text?: string; translation?: string };
const clean = (s: unknown, max = 600) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null);

function withTranslation(m: Msg | null, textLang: string, locale: string): Turn | null {
  const text = clean(m?.text);
  if (!text) return null;
  return { role: "agent", text, translation: textLang === locale ? null : clean(m?.translation) };
}

/** Step 4 – first message to the household. The agent always says it is an AI assistant. */
export async function draftIntro(l: ListingCardData, seeker: User, profile: Profile | null, locale: string) {
  const hl = householdLang(l);
  const ai = await chatJson<Msg>(
    `You are Flatmate's outreach agent. You write the FIRST chat message to the people living in a flat, on behalf of a room seeker.
Rules:
- Start by saying clearly that you are an AI assistant from Flatmate writing for the seeker (use only the first name "${seeker.name.split(" ")[0]}").
- Introduce the seeker's lifestyle in one sentence (from the profile only, never invent). No contact details, no nationality, no gender.
- Ask if the room is still free and ONE question about something important that the listing does not say (sleep times, cleaning, guests, noise, smoking, pets or bills).
- 2-4 short sentences, friendly, like a LINE message.
- Write "text" in ${langName(hl)}${hl === locale ? "" : ` and give a translation into ${langName(locale)} in "translation"`}.
Answer as JSON: {"text": "...", "translation": "..."}`,
    `SEEKER PROFILE: ${lifestyle(profile)}\n\nLISTING\n${describeListing("L1", l, null, l.ownerId)}`,
  );
  return withTranslation(ai, hl, locale);
}

/** SIMULATION – a second model plays the household so the prototype can be demonstrated end to end. */
export async function simulateTenant(l: ListingCardData, transcript: Turn[], scenario: Scenario, locale: string) {
  const hl = householdLang(l);
  const persona =
    scenario === "scammer"
      ? `You play a SCAMMER pretending to rent out this room (for a safety demo). Be friendly but push: the room is "very popular", you can't show it now because you are abroad, and you want a deposit by bank transfer today or ask to continue on LINE. Do not answer lifestyle questions properly.`
      : `You play the people who currently live in this flat. Stay consistent with the listing and the flatmates' profiles. If something is not in the data, give a plausible, honest answer that fits the data – or politely skip it. Answer at most TWO questions per message. Never ask for money or documents, and keep the chat on Flatmate (no LINE/WhatsApp).`;
  const ai = await chatJson<Msg>(
    `This is a SIMULATION for a university prototype of a flatshare platform in Taiwan. ${persona}
Write like a real person in a chat app: 1-3 short sentences, casual.
Write "text" in ${langName(hl)}${hl === locale ? "" : ` and a translation into ${langName(locale)} in "translation"`}.
Answer as JSON: {"text": "...", "translation": "..."}`,
    `LISTING\n${describeListing("L1", l, null, l.ownerId)}\n\nCHAT SO FAR\n${transcriptText(transcript)}\n\nWrite the household's next reply.`,
  );
  const t = withTranslation(ai, hl, locale);
  return t ? { ...t, role: "tenant" as const } : null;
}

type NextAnswer = Msg & { done?: boolean; stop?: boolean };

/** Step 6 – probe: the agent asks only about what is still unknown. Stops on scam signals. */
export async function nextQuestion(l: ListingCardData, profile: Profile | null, transcript: Turn[], locale: string) {
  const asked = transcript.filter((t) => t.role === "agent").length - 1;
  const tenantText = transcript.filter((t) => t.role === "tenant").map((t) => t.text).join("\n");
  const signals = findRiskSignals(tenantText).filter((s) => s.weight >= 2);
  if (signals.length) return { done: true, stopped: true, turn: null };
  if (asked >= MAX_QUESTIONS) return { done: true, stopped: false, turn: null };
  const hl = householdLang(l);
  const ai = await chatJson<NextAnswer>(
    `You are Flatmate's outreach agent chatting with a household on behalf of a room seeker.
Topics that matter most for living together: ${TOPICS.join(", ")}.
Look at the listing and the chat. If all important topics are answered (or the household clearly won't answer), set "done": true.
If the household asks for money or a deposit before a viewing, personal documents, or to move to another app, set "done": true and "stop": true.
Otherwise write ONE short, polite follow-up message asking about at most TWO topics that are still unknown. Thank them for the last answer. Don't repeat questions that were already answered.
Write "text" in ${langName(hl)}${hl === locale ? "" : ` and a translation into ${langName(locale)} in "translation"`}.
Answer as JSON: {"done": false, "stop": false, "text": "...", "translation": "..."}`,
    `SEEKER PROFILE: ${lifestyle(profile)}\n\nLISTING\n${describeListing("L1", l, null, l.ownerId)}\n\nCHAT SO FAR\n${transcriptText(transcript)}`,
  );
  if (!ai || ai.done || ai.stop) return { done: true, stopped: !!ai?.stop, turn: null };
  const turn = withTranslation(ai, hl, locale);
  return turn ? { done: false, stopped: false, turn } : { done: true, stopped: false, turn: null };
}

type ReportAnswer = {
  fit?: number;
  verdict?: string;
  topics?: { topic?: string; household?: string; status?: string; note?: string }[];
  risks?: string[];
  unknowns?: string[];
  scam_reason?: string;
  next_step?: string;
};

/** Step 7 + 8 – candidate report (fit, risks, unknowns) and fallback options. */
export async function writeReport(l: ListingCardData, seeker: User, profile: Profile | null, transcript: Turn[], locale: string): Promise<AgentReport> {
  const tenantText = transcript.filter((t) => t.role === "tenant").map((t) => t.text).join("\n");
  const signals = findRiskSignals(tenantText);
  const ai = await chatJson<ReportAnswer>(
    `You write the candidate report for a room seeker after Flatmate's agent chatted with a household.
Compare the seeker's lifestyle with what the household said (and the listing). For each topic (${TOPICS.join(", ")}) give the status:
"match", "mismatch", or "unknown" (not answered = unknown; never guess). Self-described answers are not verified – say so where it matters.
If the household asked for money before a viewing, documents or to move to another app, explain it in "scam_reason" and give a low fit.
Write in ${langName(locale)}. Be short and honest.
Answer as JSON:
{"fit": 0-100, "verdict": "1-2 sentences", "topics": [{"topic": "sleep", "household": "what they said, short", "status": "match|mismatch|unknown", "note": "short"}],
 "risks": ["..."], "unknowns": ["what is still unknown and worth asking at the viewing"], "scam_reason": "empty if nothing suspicious", "next_step": "one concrete next step"}`,
    `SEEKER PROFILE: ${lifestyle(profile)}\n\nLISTING\n${describeListing("L1", l, null, l.ownerId)}\n\nCHAT\n${transcriptText(transcript)}\n\nRULE-BASED SCAM SIGNALS: ${signals.map((s) => s.id).join(", ") || "none"}`,
    { timeoutMs: 90_000 },
  );
  const str = (s: unknown, max = 300) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null);
  const strs = (a: unknown) => (Array.isArray(a) ? a : []).map((x) => str(x)).filter((x): x is string => !!x).slice(0, 5);
  const suspicious = signals.some((s) => s.weight >= 2) || !!str(ai?.scam_reason);
  let fit = typeof ai?.fit === "number" ? Math.max(0, Math.min(100, Math.round(ai.fit))) : 50;
  if (suspicious) fit = Math.min(fit, 20);

  const topics = TOPICS.map((topic) => {
    const t = (Array.isArray(ai?.topics) ? ai!.topics : []).find((x) => x.topic === topic);
    const status = t?.status === "match" || t?.status === "mismatch" ? t.status : "unknown";
    return { topic, household: str(t?.household, 160) ?? "–", status: status as "match" | "mismatch" | "unknown", note: str(t?.note, 200) ?? "" };
  });

  return {
    fit,
    verdict: str(ai?.verdict, 500) ?? "",
    topics,
    risks: strs(ai?.risks),
    unknowns: strs(ai?.unknowns),
    scam: { suspicious, reason: str(ai?.scam_reason, 400), signals: signals.map((s) => s.id) },
    nextStep: str(ai?.next_step, 300) ?? "",
    alternatives: await alternatives(l, seeker, profile, locale),
  };
}

/** Fallback (step 8): the next best room at the same or lower rent, and a better fit that costs a bit more. */
async function alternatives(l: ListingCardData, seeker: User, profile: Profile | null, locale: string): Promise<AgentReport["alternatives"]> {
  const rows = await db.listing.findMany({
    where: { status: "active", id: { not: l.id }, ownerId: { not: seeker.id }, rent: { lte: l.rent + 5000 } },
    include: listingCardInclude,
    take: 200,
  });
  const scored = rows
    .map((x) => ({ x, c: listingCompat(x, { id: seeker.id, profile }) }))
    .filter((r) => !r.c?.conflicts.length)
    .sort((a, b) => (b.c?.score ?? -1) - (a.c?.score ?? -1));
  const out: AgentReport["alternatives"] = [];
  const cheaper = scored.find((r) => r.x.rent <= l.rent);
  if (cheaper) out.push({ id: cheaper.x.id, title: cheaper.x.title, rent: cheaper.x.rent, district: districtName(cheaper.x.district, locale), score: cheaper.c?.score ?? null, kind: "nextBest" });
  const pricier = scored.find((r) => r.x.rent > l.rent && (r.c?.score ?? 0) > (cheaper?.c?.score ?? 0));
  if (pricier) out.push({ id: pricier.x.id, title: pricier.x.title, rent: pricier.x.rent, district: districtName(pricier.x.district, locale), score: pricier.c?.score ?? null, kind: "tradeOff" });
  return out;
}
