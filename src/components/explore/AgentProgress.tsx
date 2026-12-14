"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

type Agent = { key: string; icon: string; name: string; does: string };

/** Live view of the agents working on one area search. Refreshes the page (and the room list) every 4 s until done. */
export function AgentProgress({
  status, step, read, saved, max, agents, title, waiting, savedLabel, readLabel,
}: {
  status: string; step: string | null; read: number; saved: number; max: number;
  agents: Agent[]; title: string; waiting: string; savedLabel: string; readLabel: string;
}) {
  const router = useRouter();
  const live = status === "queued" || status === "running";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [live, router]);

  const active = agents.findIndex((a) => a.key === step);
  return (
    <section className="card mt-4 overflow-hidden" aria-live="polite">
      <div className="flex items-center justify-between gap-3 bg-teal-700 px-4 py-3 text-white">
        <p className="font-semibold">{title}</p>
        <span className="flex items-center gap-2 text-sm">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-amber-300" />
          {status === "queued" ? waiting : `${readLabel} ${read}/${max} · ${savedLabel} ${saved}`}
        </span>
      </div>
      <div className="h-1.5 bg-teal-100">
        <div className="h-full bg-amber-400 transition-all duration-700" style={{ width: `${Math.max(4, (read / max) * 100)}%` }} />
      </div>
      <ol className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-5">
        {agents.map((a, i) => {
          const now = i === active;
          const past = active > i;
          return (
            <li
              key={a.key}
              className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-center transition ${
                now ? "border-teal-600 bg-teal-50 shadow-md" : past ? "border-teal-100 bg-white opacity-80" : "border-stone-200 bg-stone-50 opacity-60"
              }`}
            >
              <span className={`text-3xl ${now ? "animate-bounce" : ""}`}>{a.icon}</span>
              <span className="text-sm font-semibold text-stone-800">{a.name}</span>
              <span className="text-xs text-stone-500">{a.does}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
