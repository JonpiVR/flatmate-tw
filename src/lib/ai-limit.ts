import "server-only";

// Prototype rate limit for the AI tools (in memory, per user and tool, resets when the server restarts).
// Protects the shared CGU gateway from loops or abuse.
const hits = new Map<string, number[]>();
const DAY = 864e5;

export function aiAllowed(userId: string, tool: string, perDay = 40) {
  const key = `${tool}:${userId}`;
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < DAY);
  if (list.length >= perDay) {
    hits.set(key, list);
    return false;
  }
  list.push(now);
  hits.set(key, list);
  return true;
}
