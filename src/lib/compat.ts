import type { Profile } from "@prisma/client";
import { COOKING, GUESTS, NOISE, SLEEP, WFH } from "./options";

// Weights are deliberately in one place so we can tune them after user feedback.
export const COMPAT_WEIGHTS = {
  sleepSchedule: 3,
  cleanliness: 3,
  noise: 2,
  guests: 2,
  cooking: 1,
  wfh: 1,
  languages: 2,
} as const;

type P = Pick<Profile, "sleepSchedule" | "cleanliness" | "cooking" | "guests" | "smoking" | "pets" | "noise" | "wfh" | "languages">;

export type CompatResult = {
  score: number | null; // 0-100, null if not enough data
  conflicts: ("smoking" | "pets")[]; // hard filters: shown as warning, not scored
  details: { attr: keyof typeof COMPAT_WEIGHTS; match: number }[]; // match 0..1 averaged over flatmates
};

function ordinal(list: readonly string[], a: string | null, b: string | null): number | null {
  const i = a ? list.indexOf(a) : -1;
  const j = b ? list.indexOf(b) : -1;
  if (i < 0 || j < 0) return null;
  return 1 - Math.abs(i - j) / (list.length - 1);
}

function pairMatch(seeker: P, mate: P): Partial<Record<keyof typeof COMPAT_WEIGHTS, number>> {
  const m: Partial<Record<keyof typeof COMPAT_WEIGHTS, number>> = {};
  const set = (k: keyof typeof COMPAT_WEIGHTS, v: number | null) => {
    if (v !== null) m[k] = v;
  };
  set("sleepSchedule", ordinal(SLEEP, seeker.sleepSchedule, mate.sleepSchedule));
  set("cooking", ordinal(COOKING, seeker.cooking, mate.cooking));
  set("guests", ordinal(GUESTS, seeker.guests, mate.guests));
  set("noise", ordinal(NOISE, seeker.noise, mate.noise));
  set("wfh", ordinal(WFH, seeker.wfh, mate.wfh));
  if (seeker.cleanliness && mate.cleanliness) set("cleanliness", 1 - Math.abs(seeker.cleanliness - mate.cleanliness) / 4);
  if (seeker.languages.length && mate.languages.length)
    set("languages", seeker.languages.some((l) => mate.languages.includes(l)) ? 1 : 0);
  return m;
}

export function compatibility(seeker: P | null | undefined, flatmates: (P | null | undefined)[]): CompatResult {
  const mates = flatmates.filter(Boolean) as P[];
  if (!seeker || !mates.length) return { score: null, conflicts: [], details: [] };

  const conflicts = new Set<"smoking" | "pets">();
  for (const f of mates) {
    if (seeker.smoking === "no" && f.smoking === "yes") conflicts.add("smoking");
    if (seeker.smoking === "yes" && f.smoking === "no") conflicts.add("smoking");
    if (seeker.pets === "no" && f.pets === "have") conflicts.add("pets");
    if (seeker.pets === "have" && f.pets === "no") conflicts.add("pets");
  }

  const sums: Partial<Record<keyof typeof COMPAT_WEIGHTS, { s: number; n: number }>> = {};
  for (const f of mates) {
    for (const [k, v] of Object.entries(pairMatch(seeker, f)) as [keyof typeof COMPAT_WEIGHTS, number][]) {
      const e = (sums[k] ??= { s: 0, n: 0 });
      e.s += v;
      e.n += 1;
    }
  }
  const details = (Object.keys(sums) as (keyof typeof COMPAT_WEIGHTS)[]).map((attr) => ({
    attr,
    match: sums[attr]!.s / sums[attr]!.n,
  }));
  const wSum = details.reduce((a, d) => a + COMPAT_WEIGHTS[d.attr], 0);
  // need at least a few attributes, otherwise the number means nothing
  if (wSum < 5) return { score: null, conflicts: [...conflicts], details };
  const score = Math.round((100 * details.reduce((a, d) => a + d.match * COMPAT_WEIGHTS[d.attr], 0)) / wSum);
  return { score, conflicts: [...conflicts], details };
}
