import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";

/** Polling endpoint: messages after a given timestamp; marks the conversation as read. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return Response.json({ error: "login" }, { status: 401 });
  const part = await db.conversationParticipant.findUnique({ where: { conversationId_userId: { conversationId: id, userId: user.id } } });
  if (!part) return Response.json({ error: "forbidden" }, { status: 403 });
  const after = new URL(req.url).searchParams.get("after");
  const since = after ? new Date(after) : new Date(0);
  const messages = await db.message.findMany({
    where: { conversationId: id, createdAt: { gt: isNaN(since.getTime()) ? new Date(0) : since } },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: { id: true, senderId: true, body: true, createdAt: true },
  });
  if (messages.length) {
    await db.conversationParticipant.update({ where: { conversationId_userId: { conversationId: id, userId: user.id } }, data: { lastReadAt: new Date() } });
  }
  const other = await db.conversationParticipant.findFirst({ where: { conversationId: id, userId: { not: user.id } }, select: { lastReadAt: true } });
  return Response.json({ messages, otherReadAt: other?.lastReadAt ?? null });
}
