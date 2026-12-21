"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

type Room = { id: string; title: string; rent: number; district: string; score: number | null; photo: string | null };
type Msg = {
  role: "user" | "assistant";
  content: string;
  sig?: string; // server signature of an assistant reply – unsigned turns are ignored as history
  rooms?: Room[];
  links?: { href: string; label: string }[];
  check?: { level: string; summary: string | null };
};

const LEVEL = { low: "✅", approved: "✅", medium: "⚠️", high: "⛔", none: "🛡️" } as Record<string, string>;

/** Small AI assistant in the corner of every page (like the help chat on many websites). */
export default function AssistantWidget({ loggedIn }: { loggedIn: boolean }) {
  const t = useTranslations("assistant");
  const locale = useLocale();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const onListing = /^\/listings\/[a-z0-9]{20,40}$/.test(path);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy, open]);
  if (path.startsWith("/messages/")) return null; // the chat has its own input at the bottom

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: q }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      const r = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map((m) => ({ role: m.role, content: m.content.slice(0, 2000), sig: m.sig })), path, locale }),
      });
      const j = await r.json();
      if (!r.ok) setMsgs([...next, { role: "assistant", content: t(j.error === "limit" ? "errLimit" : "errGeneric") }]);
      else setMsgs([...next, { role: "assistant", content: j.reply, sig: j.sig, rooms: j.rooms, links: j.links, check: j.check }]);
    } catch {
      setMsgs([...next, { role: "assistant", content: t("errGeneric") }]);
    } finally {
      setBusy(false);
    }
  }

  const suggestions = [
    ...(onListing ? [t("sugSafe"), t("sugAgent")] : []),
    t("sugFind"),
    t("sugLease"),
    t("sugDeposit"),
  ].slice(0, 4);

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label={t("open")}
          className="fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-full bg-teal-700 px-4 py-3 text-white shadow-lg hover:bg-teal-800 md:bottom-6"
        >
          <span className="text-xl">💬</span>
          <span className="hidden text-sm font-medium sm:inline">{t("button")}</span>
        </button>
      )}
      {open && (
        <div className="fixed inset-x-2 bottom-20 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-stone-200 sm:inset-x-auto sm:right-4 sm:w-[380px] md:bottom-6">
          <div className="flex items-center justify-between bg-teal-700 px-4 py-3 text-white">
            <div>
              <div className="font-semibold">🤖 {t("title")}</div>
              <div className="text-xs text-teal-100">{t("subtitle")}</div>
            </div>
            <button onClick={() => setOpen(false)} aria-label={t("close")} className="rounded-full px-2 text-xl hover:bg-white/10">×</button>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            <div className="mb-2 max-w-[85%] rounded-2xl rounded-bl-sm bg-stone-100 px-3 py-2 text-sm">{t("hello")}</div>
            {!loggedIn ? (
              <Link href="/login" className="btn-primary mt-2 w-full text-sm">{t("login")}</Link>
            ) : (
              <>
                {msgs.map((m, i) => (
                  <div key={i} className={`mb-2 flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                    <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.role === "user" ? "rounded-br-sm bg-teal-700 text-white" : "rounded-bl-sm bg-stone-100"}`}>
                      {m.content}
                    </div>
                    {m.check && (
                      <div className="mt-1 max-w-[85%] rounded-xl bg-white p-2 text-xs ring-1 ring-stone-200">
                        <b>{LEVEL[m.check.level] ?? "🛡️"} {t(`level.${m.check.level in LEVEL ? m.check.level : "none"}`)}</b>
                        {m.check.summary && <div className="mt-0.5 text-stone-600">{m.check.summary}</div>}
                      </div>
                    )}
                    {m.rooms && (
                      <div className="mt-1 flex w-full flex-col gap-1.5">
                        {m.rooms.length === 0 && <div className="text-xs text-stone-500">{t("noRooms")}</div>}
                        {m.rooms.map((r) => (
                          <Link key={r.id} href={`/listings/${r.id}`} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl bg-white p-2 text-xs ring-1 ring-stone-200 hover:bg-stone-50">
                            <div className="h-12 w-14 shrink-0 overflow-hidden rounded-lg bg-stone-200">{r.photo && <img src={r.photo} alt="" className="h-full w-full object-cover" />}</div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium">{r.title}</div>
                              <div className="text-stone-500">NT${r.rent.toLocaleString()} · {r.district}</div>
                            </div>
                            {r.score !== null && <span className="chip bg-teal-700 font-semibold text-white">{r.score}%</span>}
                          </Link>
                        ))}
                      </div>
                    )}
                    {m.links && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {m.links.map((l) => (
                          <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-full border border-teal-700 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50">
                            {l.label} →
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {busy && (
                  <div className="mb-2 flex items-center gap-2 text-xs text-stone-500">
                    <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" /> {t("thinking")}
                  </div>
                )}
                {msgs.length === 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {suggestions.map((s) => (
                      <button key={s} onClick={() => send(s)} className="rounded-full bg-teal-50 px-3 py-1 text-left text-xs text-teal-900 hover:bg-teal-100">{s}</button>
                    ))}
                  </div>
                )}
              </>
            )}
            <div ref={end} />
          </div>

          {loggedIn && (
            <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="flex gap-2 border-t border-stone-200 p-2">
              <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={1000} placeholder={t("placeholder")} className="input flex-1 py-2 text-sm" />
              <button disabled={busy || !input.trim()} className="btn-primary px-4 text-sm">{t("send")}</button>
            </form>
          )}
          <div className="border-t border-stone-100 px-3 py-1.5 text-[10px] text-stone-400">{t("disclaimer")}</div>
        </div>
      )}
    </>
  );
}
