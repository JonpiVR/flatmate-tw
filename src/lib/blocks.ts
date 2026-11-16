import "server-only";
import { db } from "./db";

/** True if a blocked b or b blocked a. */
export async function blockedEitherWay(a: string, b: string) {
  const n = await db.block.count({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
  });
  return n > 0;
}

/** Users hidden for this user: the ones they blocked and the ones who blocked them. */
export async function hiddenUserIds(userId: string | null | undefined): Promise<string[]> {
  if (!userId) return [];
  const rows = await db.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return [...new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)))];
}

export async function iBlocked(me: string, other: string) {
  return !!(await db.block.findUnique({ where: { blockerId_blockedId: { blockerId: me, blockedId: other } } }));
}
