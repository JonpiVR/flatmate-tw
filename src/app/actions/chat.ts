"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { notifyNewMessage } from "@/lib/notify";
import { canSendMessage, canStartConversation } from "@/lib/ratelimit";
import { blockedEitherWay } from "@/lib/blocks";
import { paymentRequest } from "@/lib/risk-patterns";

/** Seeker contacts the offerer: opens (or reuses) the conversation for this listing. */
export async function startConversation(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const listingId = String(form.get("listingId"));
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  if (!user.consentAt) redirect(`/${locale}/welcome`);
  const l = await db.listing.findUnique({ where: { id: listingId } });
  if (!l || l.demo || l.status !== "active" || l.ownerId === user.id) redirect(`/${locale}/listings/${listingId}`);
  if (await blockedEitherWay(user.id, l.ownerId)) redirect(`/${locale}/listings/${listingId}`);
  const existing = await db.conversation.findFirst({
    where: { listingId, participants: { some: { userId: user.id } } },
  });
  if (existing) redirect(`/${locale}/messages/${existing.id}`);
  if (!(await canStartConversation(user.id, user.createdAt))) redirect(`/${locale}/listings/${listingId}?limit=1`);
  const c = await db.conversation.create({
    data: { listingId, participants: { create: [{ userId: user.id, lastReadAt: new Date() }, { userId: l.ownerId }] } },
  });
  redirect(`/${locale}/messages/${c.id}`);
}

export async function sendMessage(conversationId: string, body: string) {
  const user = await getUser();
  if (!user) return { error: "login" as const };
  const text = body.trim().slice(0, 4000);
  if (!text) return { error: "empty" as const };
  const part = await db.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId: user.id } },
  });
  if (!part) return { error: "forbidden" as const };
  const other = await db.conversationParticipant.findFirst({ where: { conversationId, userId: { not: user.id } }, select: { userId: true } });
  if (other && (await blockedEitherWay(user.id, other.userId))) return { error: "blocked" as const };
  if (!(await canSendMessage(user.id))) return { error: "limit" as const };
  // Trust & Safety: accounts flagged as likely fake are frozen until a moderator reviewed them,
  // and nobody can send bank account numbers together with a payment request in the chat.
  if (user.riskLevel === "high") return { error: "review" as const };
  if (paymentRequest(text)) return { error: "payment" as const };
  const now = new Date();
  const m = await db.message.create({ data: { conversationId, senderId: user.id, body: text, createdAt: now } });
  await db.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: now } });
  await db.conversationParticipant.update({
    where: { conversationId_userId: { conversationId, userId: user.id } },
    data: { lastReadAt: now },
  });
  notifyNewMessage(conversationId, user.id, text).catch((e) => console.error("notify failed", e));
  revalidatePath("/", "layout");
  return { ok: true as const, id: m.id };
}
