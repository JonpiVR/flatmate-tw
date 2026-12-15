// Area searches the explorer agents run (see scripts/explorer/worker.mjs).
export const REUSE_HOURS = 24; // same area within this time is answered from saved rooms, the source is not asked again
export const MAX_POSTS = 20; // posts the agents read per search (worker: EXPLORER_MAX_POSTS)

/** "林口區 " -> "林口". Returns null for input the agents should not search for. */
export function normArea(q: string | undefined | null): string | null {
  const a = (q ?? "").trim().replace(/\s+/g, "").replace(/[區市縣]$/, "");
  if (!a || a.length > 12 || !/^[\p{Script=Han}A-Za-z0-9]+$/u.test(a)) return null;
  return a;
}
