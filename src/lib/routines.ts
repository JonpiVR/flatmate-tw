import "server-only";
import { ROUTINE_QUESTIONS, type RoutineAnswers } from "./options";

// Conflict finder + team-contract drafter for a lobby (concept boards "Routine questions" and "Team contract").
// Rule-based, so it is predictable and works without the AI gateway; the AI can only rephrase a proposal on request.
// Everything is stored as message keys + values ({ key, values }) and rendered in both languages from messages/*.json.

export type Member = { userId: string; name: string; a: RoutineAnswers };
export type Msg = { key: string; values?: Record<string, string | number> };
export type Said = { name: string; q: string; a: string };
export type Topic = { key: string; conflict: boolean; detail: Said[] | null; proposal: Msg; cons: Msg | null };

export const answered = (a: RoutineAnswers) => ROUTINE_QUESTIONS.every((q) => a[q.key] && (q.opts as readonly string[]).includes(a[q.key]!));

const HOME: Record<string, number> = { "19": 19, "21": 21, "23": 23, "01": 25, later: 26 };
const QUIET: Record<string, number | null> = { "21": 21, "22": 22, "23": 23, "24": 24, any: null };
const NIGHTS: Record<string, number> = { none: 0, few: 2, many: 4 };
const clock = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;

/** The most common answer (ties: the first in `prefer`). */
function common(values: string[], prefer: readonly string[]) {
  const count = (v: string) => values.filter((x) => x === v).length;
  return [...prefer].sort((x, y) => count(y) - count(x))[0];
}
const same = (ms: Member[], q: keyof RoutineAnswers) => new Set(ms.map((m) => m.a[q])).size === 1;
const said = (m: Member, q: string): Said => ({ name: m.name, q, a: String(m.a[q as keyof RoutineAnswers]) });

export function findTopics(ms: Member[]): Topic[] {
  const out: Topic[] = [];

  // Quiet hours: someone usually comes home after someone else wants quiet.
  const quiet = ms.filter((m) => QUIET[m.a.quietFrom!] != null).sort((x, y) => QUIET[x.a.quietFrom!]! - QUIET[y.a.quietFrom!]!);
  const late = [...ms].sort((x, y) => HOME[y.a.homeBy!] - HOME[x.a.homeBy!])[0];
  const from = quiet.length ? QUIET[quiet[0].a.quietFrom!]! : 23;
  const quietCons = { key: "cons_quiet" };
  if (quiet.length && late !== quiet[0] && HOME[late.a.homeBy!] > from) {
    const agreed = Math.min(from + 1, 24);
    out.push({
      key: "quiet", conflict: true, detail: [said(quiet[0], "quietFrom"), said(late, "homeBy")], cons: quietCons,
      proposal: HOME[late.a.homeBy!] > agreed
        ? { key: "p_quietLate", values: { from: clock(agreed), shower: clock(Math.min(HOME[late.a.homeBy!], 25)) } }
        : { key: "p_quiet", values: { from: clock(agreed) } },
    });
  } else out.push({ key: "quiet", conflict: false, detail: null, proposal: { key: "p_quiet", values: { from: clock(from) } }, cons: quietCons });

  // Cleaning shared spaces.
  const clean = common(ms.map((m) => m.a.cleaning!), ["rota", "cleaner", "asgo"]);
  out.push({
    key: "cleaning", conflict: !same(ms, "cleaning"), detail: same(ms, "cleaning") ? null : ms.map((m) => said(m, "cleaning")),
    proposal: { key: `p_clean_${clean}` }, cons: clean === "cleaner" ? null : { key: `cons_clean_${clean}` },
  });

  // Guests: overnight is what people disagree about; day visitors leave by quiet hours.
  const byNights = [...ms].sort((x, y) => NIGHTS[x.a.overnight!] - NIGHTS[y.a.overnight!]);
  const lo = NIGHTS[byNights[0].a.overnight!], hi = NIGHTS[byNights[byNights.length - 1].a.overnight!];
  const nights = lo === hi ? lo : lo === 0 ? hi / 2 : lo;
  out.push({
    key: "guests", conflict: lo !== hi, detail: lo === hi ? null : [said(byNights[byNights.length - 1], "overnight"), said(byNights[0], "overnight")],
    proposal: nights ? { key: "p_guests", values: { nights } } : { key: "p_guestsNone" }, cons: null,
  });

  // Bills.
  out.push({
    key: "bills", conflict: !same(ms, "bills"), detail: same(ms, "bills") ? null : ms.map((m) => said(m, "bills")),
    proposal: { key: same(ms, "bills") ? `p_bills_${ms[0].a.bills}` : "p_bills_mix" }, cons: null,
  });

  // Kitchen: a clause when someone cooks most days (no conflict).
  if (ms.some((m) => m.a.cooking === "most")) out.push({ key: "kitchen", conflict: false, detail: null, proposal: { key: "p_kitchen" }, cons: null });

  // Pets.
  const pet = ms.find((m) => m.a.pets === "have"), noPet = ms.find((m) => m.a.pets === "no");
  if (pet) out.push({ key: "pets", conflict: !!noPet, detail: noPet ? [said(pet, "pets"), said(noPet, "pets")] : null, proposal: { key: "p_pets" }, cons: null });

  // Smoking: never inside unless everyone smokes inside.
  const inside = ms.filter((m) => m.a.smoking === "inside");
  if (inside.length && inside.length < ms.length) {
    const other = ms.find((m) => m.a.smoking !== "inside")!;
    out.push({ key: "smoking", conflict: true, detail: [said(inside[0], "smoking"), said(other, "smoking")], proposal: { key: "p_smokeOut" }, cons: null });
  } else if (!inside.length) {
    out.push({ key: "smoking", conflict: false, detail: null, proposal: { key: ms.some((m) => m.a.smoking === "outside") ? "p_smokeOut" : "p_smokeNone" }, cons: null });
  }

  // Shared household things.
  out.push({
    key: "shared", conflict: !same(ms, "shared"), detail: same(ms, "shared") ? null : ms.map((m) => said(m, "shared")),
    proposal: { key: same(ms, "shared") ? `p_shared_${ms[0].a.shared}` : "p_shared_fund" }, cons: null,
  });

  // Leaving: always the last clause (agreed with the team, see concept board).
  out.push({ key: "leaving", conflict: false, detail: null, proposal: { key: "p_leaving" }, cons: null });
  return out;
}
