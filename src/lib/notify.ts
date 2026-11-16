import "server-only";
import * as webpush from "web-push";
import { db } from "./db";
import { sendEmail } from "./email";
import { PUBLIC_URL, PUSH_ENABLED } from "./config";

if (PUSH_ENABLED) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:admin@example.com",
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
}

const EMAIL_COOLDOWN_MS = 15 * 60 * 1000;

/** New chat message: web push + LINE (if configured) every time, email at most every 15 min per conversation. */
export async function notifyNewMessage(conversationId: string, senderId: string, preview: string) {
  const conv = await db.conversation.findUnique({
    where: { id: conversationId },
    include: { participants: { include: { user: true } }, listing: { select: { title: true } } },
  });
  if (!conv) return;
  const sender = conv.participants.find((p) => p.userId === senderId)?.user;
  for (const p of conv.participants) {
    if (p.userId === senderId) continue;
    const u = p.user;
    const zh = u.locale !== "en";
    const url = `${PUBLIC_URL}/${zh ? "zh-TW" : "en"}/messages/${conversationId}`;
    const title = zh ? `${sender?.name ?? "有人"} 傳了訊息給你` : `New message from ${sender?.name ?? "someone"}`;
    const body = preview.slice(0, 120);

    if (PUSH_ENABLED) {
      const subs = await db.pushSubscription.findMany({ where: { userId: u.id } });
      for (const s of subs) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title, body, url }),
          );
        } catch (e: unknown) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await db.pushSubscription.delete({ where: { id: s.id } });
        }
      }
    }

    if (u.lineId && process.env.LINE_MESSAGING_TOKEN) {
      await fetch("https://api.line.me/v2/bot/message/push", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.LINE_MESSAGING_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ to: u.lineId, messages: [{ type: "text", text: `${title}\n${body}\n${url}` }] }),
      }).catch(() => {});
    }

    const unread = !p.lastReadAt || p.lastReadAt < conv.lastMessageAt;
    const cooled = !p.lastEmailAt || Date.now() - p.lastEmailAt.getTime() > EMAIL_COOLDOWN_MS;
    if (u.email && u.notifyEmail && unread && cooled) {
      const listing = conv.listing.title;
      const text = zh
        ? `${title}（${listing}）：\n\n${body}\n\n回覆：${url}\n\n不想收到 email 通知？到「設定」關閉。`
        : `${title} (${listing}):\n\n${body}\n\nReply: ${url}\n\nTurn off email notifications in Settings.`;
      if (await sendEmail(u.email, title, text)) {
        await db.conversationParticipant.update({
          where: { conversationId_userId: { conversationId, userId: u.id } },
          data: { lastEmailAt: new Date() },
        });
      }
    }
  }
}
