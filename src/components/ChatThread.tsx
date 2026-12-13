"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { sendMessage } from "@/app/actions/chat";
import ReportButton from "./ReportButton";
import { chatWarning } from "@/lib/risk-patterns";

type Msg = { id: string; senderId: string; body: string; createdAt: string };

export default function ChatThread({ conversationId, me, initial, initialOtherRead, locale, disabled = false }: { conversationId: string; me: string; initial: Msg[]; initialOtherRead: string | null; locale: string; disabled?: boolean }) {
  const t = useTranslations("messages");
  const tw = useTranslations("ai.chatWarn");
  const [msgs, setMsgs] = useState(initial);
  const [otherRead, setOtherRead] = useState(initialOtherRead);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);
  const last = useRef(initial.at(-1)?.createdAt ?? null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [msgs.length]);

  useEffect(() => {
    let stop = false;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      const q = last.current ? `?after=${encodeURIComponent(last.current)}` : "";
      const res = await fetch(`/api/conversations/${conversationId}/messages${q}`, { cache: "no-store" });
      if (!res.ok || stop) return;
      const j = (await res.json()) as { messages: Msg[]; otherReadAt: string | null };
      setOtherRead(j.otherReadAt);
      if (j.messages.length) {
        last.current = j.messages.at(-1)!.createdAt;
        setMsgs((cur) => {
          const ids = new Set(cur.map((m) => m.id));
          return [...cur, ...j.messages.filter((m) => !ids.has(m.id))];
        });
      }
    };
    const iv = setInterval(poll, 4000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      stop = true;
      clearInterval(iv);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [conversationId]);

  const time = (s: string) => new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Taipei" }).format(new Date(s));
  const lastMine = [...msgs].reverse().find((m) => m.senderId === me);

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2 pb-4">
        {msgs.length === 0 && <p className="py-8 text-center text-sm text-stone-500">{t("empty")}</p>}
        {msgs.map((m) => {
          const mine = m.senderId === me;
          return (
            <div key={m.id} className={`group flex flex-col ${mine ? "items-end" : "items-start"}`}>
              <div className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 ${mine ? "rounded-br-sm bg-teal-700 text-white" : "rounded-bl-sm bg-white shadow-sm"}`}>
                {m.body}
              </div>
              {(() => {
                // Trust & Safety: live warning when a message asks for money, documents or to move off the platform
                const w = chatWarning(m.body);
                return w ? (
                  <div className="mt-1 max-w-[80%] rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                    🛡️ {tw(mine ? "mine" : w)}
                  </div>
                ) : null;
              })()}
              <div className="mt-0.5 flex gap-2 text-[11px] text-stone-400">
                <span>{time(m.createdAt)}</span>
                {mine && lastMine?.id === m.id && otherRead && new Date(otherRead) >= new Date(m.createdAt) && <span>{t("read")}</span>}
                {!mine && <ReportButton type="message" id={m.id} small />}
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      {!disabled && <form
        className="sticky bottom-16 flex gap-2 border-t border-stone-200 bg-stone-50 py-3 md:bottom-0"
        onSubmit={(e) => {
          e.preventDefault();
          const body = text.trim();
          if (!body) return;
          start(async () => {
            const r = await sendMessage(conversationId, body);
            if ("error" in r) {
              setErr(t(`error.${r.error}`));
              return;
            }
            setErr(null);
            setText("");
            const now = new Date().toISOString();
            setMsgs((cur) => [...cur, { id: r.id, senderId: me, body, createdAt: now }]);
          });
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !("ontouchstart" in window)) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          rows={1}
          maxLength={4000}
          placeholder={t("placeholder")}
          className="input max-h-40 min-h-[44px] resize-none"
        />
        <button disabled={pending || !text.trim()} className="btn-primary shrink-0">{t("send")}</button>
      </form>}
      {err && <p className="pb-2 text-sm text-red-600">{err}</p>}
    </div>
  );
}
