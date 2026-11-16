import "server-only";
import { db } from "./db";

/** Number of conversations with messages the user hasn't read yet. */
export async function unreadCount(userId: string): Promise<number> {
  const rows = await db.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) AS n FROM "ConversationParticipant" p
    JOIN "Conversation" c ON c.id = p."conversationId"
    WHERE p."userId" = ${userId}
      AND (p."lastReadAt" IS NULL OR p."lastReadAt" < c."lastMessageAt")
      AND EXISTS (SELECT 1 FROM "Message" m WHERE m."conversationId" = c.id AND m."senderId" <> ${userId})`;
  return Number(rows[0]?.n ?? 0);
}
