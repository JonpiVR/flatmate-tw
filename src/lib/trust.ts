import "server-only";
import { db } from "./db";
import { chatJson, AI_ENABLED } from "./ai";
import { findRiskSignals, type RiskSignal } from "./risk-patterns";
import { districtById } from "./districts";
import { districtMedians } from "./listings";

// Trust & Safety check: rule-based signals + an LLM review. The result is a risk level and a graduated platform
// action. The AI never bans anyone on its own: "high" means a human moderator reviews the case.

export type CheckKind = "listing" | "profile" | "message";
export type RiskLevel = "low" | "medium" | "high";

export type TrustSignal = { id: string; positive: boolean; evidence?: string };
export type TrustResult = {
  level: RiskLevel;
  score: number; // 0-100, higher = riskier
  ruleScore: number;
  aiScore: number | null;
  summary: string | null;
  flags: { title: string; evidence: string; why: string }[];
  questions: string[];
  advice: string[];
  signals: TrustSignal[]; // rule signals (negative) and trust signals (positive)
  usedAi: boolean;
};

type AiAnswer = {
  risk_score?: number;
  summary?: string;
  flags?: { title?: string; evidence?: string; why?: string }[];
  questions?: string[];
  advice?: string[];
};

function systemPrompt(kind: CheckKind, locale: string) {
  const lang = locale === "en" ? "English" : "Traditional Chinese as used in Taiwan (繁體中文)";
  const what = { listing: "a room listing", profile: "a user profile", message: "a chat message" }[kind];
  return `You are the Trust & Safety assistant of Flatmate, a flatshare platform in Taipei, Taiwan, used by many international students and newcomers who don't read Chinese well.
You review ${what} and estimate how likely it is a rental scam or a fake profile.

Typical scams in Taiwan: deposit or "reservation fee" before a viewing, landlord "abroad" who will mail the keys, moving the chat to LINE/WhatsApp quickly, payment by bank transfer to a personal account, asking for passport/ARC photos early, prices far below the district average, stock photos, copied texts, pressure ("many people are asking").
Signs of a fake profile: contradictions (age/school/job don't fit together), generic or copied bio, pushy contact requests, asking for money or documents, no concrete details.

Rules:
- Judge only from the text and facts given. Quote short evidence (max 15 words) exactly from the text.
- Be fair: a normal listing or profile with no red flags must get a low score. Don't flag something just because it is in Chinese or English, or because of nationality, gender or religion.
- Write in ${lang}. Keep it short and practical for a newcomer.

Answer as JSON:
{"risk_score": 0-100,
 "summary": "1-2 sentences: is this likely safe, suspicious or a scam, and why",
 "flags": [{"title": "short name of the red flag", "evidence": "exact short quote", "why": "why this is risky"}],
 "questions": ["2-3 questions the user should ask before going further"],
 "advice": ["2-3 concrete safety steps"]}`;
}

export function levelOf(score: number): RiskLevel {
  return score >= 65 ? "high" : score >= 35 ? "medium" : "low";
}

export async function trustCheck(
  kind: CheckKind,
  text: string,
  locale: string,
  extra: { facts?: string; signals?: TrustSignal[] } = {},
): Promise<TrustResult> {
  const rules: RiskSignal[] = findRiskSignals(text);
  const extraSignals = extra.signals ?? [];
  const negatives = extraSignals.filter((s) => !s.positive).length;
  const positives = extraSignals.filter((s) => s.positive).length;
  const ruleScore = Math.max(0, Math.min(100, rules.reduce((a, s) => a + s.weight * 15, 0) + negatives * 20 - positives * 5));

  let ai: AiAnswer | null = null;
  if (AI_ENABLED) {
    const ruleText = rules.length ? rules.map((s) => `- ${s.id}: "${s.evidence}"`).join("\n") : "- none";
    const facts = extra.facts ? `\nFACTS FROM THE PLATFORM\n${extra.facts}\n` : "";
    ai = await chatJson<AiAnswer>(
      systemPrompt(kind, locale),
      `TEXT TO REVIEW (${kind})\n"""\n${text.slice(0, 4000)}\n"""\n${facts}\nRULE-BASED SIGNALS ALREADY FOUND\n${ruleText}`,
    );
  }
  const aiScore = typeof ai?.risk_score === "number" ? Math.max(0, Math.min(100, Math.round(ai.risk_score))) : null;
  // The stricter of the two decides: rules catch known patterns, the AI catches the rest.
  const score = Math.round(aiScore === null ? ruleScore : Math.max(aiScore, ruleScore));
  const str = (s: unknown, max: number) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null);

  return {
    level: levelOf(score),
    score,
    ruleScore,
    aiScore,
    summary: str(ai?.summary, 400),
    flags: (Array.isArray(ai?.flags) ? ai!.flags : [])
      .map((f) => ({ title: str(f.title, 80) ?? "", evidence: str(f.evidence, 160) ?? "", why: str(f.why, 300) ?? "" }))
      .filter((f) => f.title)
      .slice(0, 6),
    questions: (Array.isArray(ai?.questions) ? ai!.questions : []).map((q) => str(q, 200)).filter((q): q is string => !!q).slice(0, 4),
    advice: (Array.isArray(ai?.advice) ? ai!.advice : []).map((q) => str(q, 200)).filter((q): q is string => !!q).slice(0, 4),
    signals: [...rules.map((s) => ({ id: s.id, positive: false, evidence: s.evidence })), ...extraSignals],
    usedAi: !!ai,
  };
}

/** Builds the text + platform facts for a listing on Flatmate (account age, verification, price vs. district median). */
export async function listingForCheck(id: string) {
  const l = await db.listing.findUnique({ where: { id }, include: { owner: true } });
  if (!l || l.status === "removed") return null;
  const medians = await districtMedians();
  const median = medians[l.district];
  const ageDays = Math.floor((Date.now() - l.owner.createdAt.getTime()) / 864e5);
  const signals: TrustSignal[] = [];
  if (median && l.rent < median * 0.6) signals.push({ id: "too_good", positive: false, evidence: `NT$${l.rent} / median NT$${Math.round(median)}` });
  if (ageDays < 2) signals.push({ id: "new_account", positive: false });
  if (l.owner.verifiedEduEmail) signals.push({ id: "verified_edu", positive: true });
  if (l.owner.verifiedPhotoAt) signals.push({ id: "verified_photo", positive: true });
  if (ageDays >= 30) signals.push({ id: "old_account", positive: true });
  if (l.canRegister || l.canSubsidy) signals.push({ id: "official_conditions", positive: true });
  const text = `${l.title}\n\n${l.description}\n\nRent NT$${l.rent}/month${l.deposit ? `, deposit NT$${l.deposit}` : ""}${l.utilitiesNote ? `, utilities: ${l.utilitiesNote}` : ""}`;
  const facts = [
    `district: ${districtById(l.district)?.en ?? l.district}`,
    median ? `median rent in this district on Flatmate: NT$${Math.round(median)}` : "median rent: not enough data",
    `account age of the poster: ${ageDays} days`,
    `poster verified university email: ${l.owner.verifiedEduEmail ? "yes" : "no"}`,
    `poster verified photo (selfie check): ${l.owner.verifiedPhotoAt ? "yes" : "no"}`,
    `household registration possible: ${l.canRegister ? "yes" : "no"}; rent subsidy possible: ${l.canSubsidy ? "yes" : "no"}`,
  ].join("\n");
  return { listing: l, text, facts, signals };
}
