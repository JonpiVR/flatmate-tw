import { getTranslations } from "next-intl/server";
import { LobbyChat, type ChatLine } from "./LobbyChat";

type Msg = { id: string; senderId: string | null; body: string | null; event: unknown; createdAt: Date; sender: { name: string; avatarUrl: string | null } | null };

/** Lobby chat with the AI moderator's event lines, in the viewer's language. */
export async function LobbyChatBox({ lobbyId, messages, userId, locale, canWrite, title }: { lobbyId: string; messages: Msg[]; userId: string | undefined; locale: string; canWrite: boolean; title?: string }) {
  const t = await getTranslations("lobby");
  const when = (d: Date, withTime: boolean) =>
    d.toLocaleString(locale === "en" ? "en-GB" : "zh-TW", { timeZone: "Asia/Taipei", weekday: "short", day: "numeric", month: "short", ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}) });
  const time = (d: Date) => d.toLocaleTimeString(locale === "en" ? "en-GB" : "zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false });
  const lines: ChatLine[] = messages.map((m) => {
    if (!m.senderId || !m.sender) {
      const ev = (m.event ?? {}) as { key?: string; values?: Record<string, string | number> };
      const v = { ...(ev.values ?? {}) };
      if (typeof v.topic === "string") v.topic = t(`topic_${v.topic}`);
      if (ev.key === "proposal" || ev.key === "checkinAi") v.text = String(locale === "en" ? v.en : v.zh);
      for (const k of ["when", "date"] as const) if (typeof v[k] === "string") v[k] = when(new Date(v[k] as string), k === "when");
      return { id: m.id, who: "ai", name: "AI", avatarUrl: null, time: time(m.createdAt), text: ev.key ? t(`ev_${ev.key}`, v) : "" };
    }
    return { id: m.id, who: m.senderId === userId ? "me" : "other", name: m.sender.name, avatarUrl: m.sender.avatarUrl, time: time(m.createdAt), text: m.body ?? "" };
  });
  return (
    <LobbyChat
      lobbyId={lobbyId}
      lines={lines}
      canWrite={canWrite}
      t={{ title: title ?? t("chatTitle"), ai: t("aiName"), placeholder: t("chatPlaceholder"), send: t("send"), readOnly: t("chatClosed"), errors: { limit: t("chatLimit"), payment: t("chatPayment"), review: t("chatReview"), forbidden: t("chatForbidden") } }}
    />
  );
}
