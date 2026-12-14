// Fuse step (deterministic, no AI): one schema in, duplicates out.
// Two posts whose normalised text is >= 90% similar (Dice coefficient on character bigrams) are the same room:
// keep the more complete one and remember the other's URL.
import { normalize } from "./lib.mjs";

function bigrams(s) {
  const m = new Map();
  for (let i = 0; i < s.length - 1; i++) {
    const b = s.slice(i, i + 2);
    m.set(b, (m.get(b) ?? 0) + 1);
  }
  return m;
}

export function similarity(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const A = bigrams(a), B = bigrams(b);
  let overlap = 0;
  for (const [k, n] of A) overlap += Math.min(n, B.get(k) ?? 0);
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

// Same template from the same landlord can be >90% similar for two different rooms,
// so a text match only counts if the key facts don't contradict each other.
export function factsConflict(a, b) {
  if (a.kind && b.kind && a.kind !== b.kind) return true;
  if (a.rentMin && b.rentMin && (a.rentMin > (b.rentMax ?? b.rentMin) || b.rentMin > (a.rentMax ?? a.rentMin))) return true;
  if (a.district && b.district && a.district !== b.district) return true;
  return false;
}

export function fuse(listings, threshold = 0.9) {
  const norm = new Map(listings.map((l) => [l.id, normalize(`${l.title}\n${l.postText ?? ""}`)]));
  const pool = [];
  const merged = [];
  // most complete first, so the copy we keep is the best one
  for (const l of [...listings].sort((a, b) => a.unknown.length - b.unknown.length)) {
    let dup = null, best = 0;
    for (const p of pool) {
      const s = similarity(norm.get(l.id), norm.get(p.id));
      if (s >= threshold && s > best && !factsConflict(l, p)) { dup = p; best = s; }
    }
    if (dup) {
      dup.duplicates = [...(dup.duplicates ?? []), { url: l.source.url, similarity: Math.round(best * 100) / 100 }];
      merged.push({ kept: dup.id, dropped: l.id, similarity: best });
    } else pool.push(l);
  }
  return { pool, merged };
}
