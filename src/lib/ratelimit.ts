import "server-only";
import { db } from "./db";

const DAY = 864e5;

/** New accounts (< 7 days) may have at most 2 published listings. */
export async function canPublishListing(userId: string, createdAt: Date) {
  if (Date.now() - createdAt.getTime() > 7 * DAY) return true;
  const n = await db.listing.count({ where: { ownerId: userId, status: { in: ["active", "paused"] } } });
  return n < 2;
}

/** Max new conversations per day (10, 3 for accounts younger than a day) and messages per hour (60). */
export async function canStartConversation(userId: string, createdAt: Date) {
  const limit = Date.now() - createdAt.getTime() < DAY ? 3 : 10;
  const n = await db.conversationParticipant.count({
    where: { userId, conversation: { createdAt: { gt: new Date(Date.now() - DAY) }, listing: { ownerId: { not: userId } } } },
  });
  return n < limit;
}

export async function canSendMessage(userId: string) {
  const n = await db.message.count({ where: { senderId: userId, createdAt: { gt: new Date(Date.now() - 3600e3) } } });
  return n < 60;
}

/** Login emails: max 5 per address per hour. */
export async function canSendLoginEmail(email: string) {
  const n = await db.emailToken.count({ where: { email, createdAt: { gt: new Date(Date.now() - 3600e3) } } });
  return n < 5;
}
