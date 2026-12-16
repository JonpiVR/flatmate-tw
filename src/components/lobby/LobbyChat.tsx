"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendLobbyMessage } from "@/app/actions/lobby";
import Avatar from "@/components/Avatar";
import { SparkIcon } from "./icons";

export type ChatLine = { id: string; who: "ai" | "me" | "other"; name: string; avatarUrl: string | null; time: string; text: string };

/** Lobby chat as drawn: members' bubbles and the AI moderator's notes. Refreshes every 15 s while visible. */
export function LobbyChat({ lobbyId, lines, canWrite, t }: { lobbyId: string; lines: ChatLine[]; canWrite: boolean; t: { title: string; ai: string; placeholder: string; send: string; readOnly: string; errors: Record<string, string> } }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = setInterval(() => document.visibilityState === "visible" && router.refresh(), 15000);
    return () => clearInterval(id);
  }, [router]);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [lines.length]);
  return (
    <div className="card flex flex-col gap-3 p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t.title}</div>
      <div ref={box} className="flex max-h-[420px] flex-col gap-2.5 overflow-y-auto">
        {lines.map((l) =>
          l.who === "ai" ? (
            <div key={l.id} className="flex items-start gap-2">
              <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-teal-100 text-teal-700"><SparkIcon /></span>
              <div className="rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-2 text-[13px] text-teal-900">
                <div className="text-[11px] font-semibold text-teal-700">{t.ai}</div>
                {l.text}
              </div>
            </div>
          ) : (
            <div key={l.id} className={`flex items-start gap-2 ${l.who === "me" ? "flex-row-reverse" : ""}`}>
              <Avatar url={l.avatarUrl} name={l.name} size={28} />
              <div className={`max-w-[80%] rounded-xl px-2.5 py-2 text-[13px] ${l.who === "me" ? "bg-teal-700 text-white" : "bg-stone-100"}`}>
                <div className="text-[11px] font-semibold opacity-80">{l.name} · {l.time}</div>
                <span className="whitespace-pre-wrap break-words">{l.text}</span>
              </div>
            </div>
          ),
        )}
      </div>
      {canWrite ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const body = text;
            start(async () => {
              const r = await sendLobbyMessage(lobbyId, body);
              if ("error" in r && r.error) setErr(t.errors[r.error] ?? r.error);
              else { setText(""); setErr(null); router.refresh(); }
            });
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t.placeholder} maxLength={2000} className="input min-w-0 flex-1 text-sm" />
          <button className="btn-primary px-3.5" disabled={pending || !text.trim()}>{t.send}</button>
        </form>
      ) : (
        <p className="text-xs text-stone-500">{t.readOnly}</p>
      )}
      {err && <p className="text-xs text-red-700">{err}</p>}
    </div>
  );
}
