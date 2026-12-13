import "server-only";
import { chatJson, AI_ENABLED } from "./ai";

// Lease explainer: a Chinese rental contract -> plain-language summary, risky clauses, rights and questions.
// Not legal advice – the page says so.

export type LeaseClause = { quote: string; meaning: string; status: "ok" | "check" | "risky"; tip: string | null };
export type LeaseResult = {
  summary: string | null;
  keyTerms: { label: string; value: string }[];
  clauses: LeaseClause[];
  rights: string[];
  questions: string[];
  riskyCount: number;
};

type AiAnswer = {
  summary?: string;
  key_terms?: { label?: string; value?: string }[];
  clauses?: { quote?: string; meaning?: string; status?: string; tip?: string }[];
  rights?: string[];
  questions?: string[];
};

function systemPrompt(locale: string) {
  const lang = locale === "en" ? "English" : "Traditional Chinese as used in Taiwan (繁體中文), in very plain words";
  return `You help international students and newcomers in Taiwan understand a rental contract (often written in Chinese) before they sign.

Explain the contract clause by clause in plain language and mark each clause:
- "ok": normal and fair
- "check": unusual or unclear – the tenant should ask or negotiate
- "risky": likely unfair to the tenant or against Taiwan's mandatory rules for residential leases

Background you may use (Taiwan): the deposit for a residential lease may not exceed two months' rent; a landlord may not forbid household registration (入籍) when the tenant lives there; electricity charged by the landlord should not exceed the highest Taipower summer rate per kWh; the landlord normally pays for repairs of the building and the provided appliances unless the tenant caused the damage; early termination rules and penalties must be reasonable (often at most one month's rent); the landlord may not enter without the tenant's consent except in emergencies. Rent subsidies (租金補貼) and tax deductions usually need a registered lease and registration.

Rules:
- Use only the contract text. Quote the original clause briefly (max 25 characters/words) in "quote".
- Be calm and practical. This is not legal advice; suggest the free legal help or the city's rental consultation for serious problems.
- Write every explanation in ${lang}. Keep the quotes in the original language.

Answer as JSON:
{"summary": "2-3 sentences: what kind of contract, the overall verdict and the biggest problems",
 "key_terms": [{"label": "e.g. Rent", "value": "NT$12,800 / month, due by the 5th"}],
 "clauses": [{"quote": "short original text", "meaning": "plain explanation", "status": "ok|check|risky", "tip": "what to ask or change, or empty"}],
 "rights": ["2-4 rights the tenant has in Taiwan that relate to this contract"],
 "questions": ["3 questions to ask the landlord before signing"]}`;
}

export async function explainLease(text: string, locale: string): Promise<LeaseResult | null> {
  if (!AI_ENABLED) return null;
  const ai = await chatJson<AiAnswer>(systemPrompt(locale), `CONTRACT\n"""\n${text.slice(0, 8000)}\n"""`, { timeoutMs: 90_000 });
  if (!ai) return null;
  const str = (s: unknown, max: number) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null);
  const clauses: LeaseClause[] = (Array.isArray(ai.clauses) ? ai.clauses : [])
    .map((c) => ({
      quote: str(c.quote, 120) ?? "",
      meaning: str(c.meaning, 400) ?? "",
      status: (c.status === "risky" || c.status === "check" ? c.status : "ok") as LeaseClause["status"],
      tip: str(c.tip, 300),
    }))
    .filter((c) => c.meaning)
    .slice(0, 20);
  return {
    summary: str(ai.summary, 600),
    keyTerms: (Array.isArray(ai.key_terms) ? ai.key_terms : [])
      .map((k) => ({ label: str(k.label, 40) ?? "", value: str(k.value, 160) ?? "" }))
      .filter((k) => k.label && k.value)
      .slice(0, 8),
    clauses,
    rights: (Array.isArray(ai.rights) ? ai.rights : []).map((r) => str(r, 300)).filter((r): r is string => !!r).slice(0, 5),
    questions: (Array.isArray(ai.questions) ? ai.questions : []).map((r) => str(r, 300)).filter((r): r is string => !!r).slice(0, 4),
    riskyCount: clauses.filter((c) => c.status === "risky").length,
  };
}
