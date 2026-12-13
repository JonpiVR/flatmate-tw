"use client";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { chatWarning } from "@/lib/risk-patterns";

type Turn = { role: "agent" | "tenant"; text: string; translation: string | null };
type Report = {
  fit: number;
  verdict: string;
  topics: { topic: string; household: string; status: "match" | "mismatch" | "unknown"; note: string }[];
  risks: string[];
  unknowns: string[];
  scam: { suspicious: boolean; reason: string | null; signals: string[] };
  nextStep: string;
  alternatives: { id: string; title: string; rent: number; district: string; score: number | null; kind: "nextBest" | "tradeOff" }[];
};
type Phase = "idle" | "drafting" | "draft" | "running" | "report" | "error";
const STAGES = ["contact", "wait", "probe", "decide", "fallback"] as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function AgentRunner({ locale, listing }: { locale: string; listing: { id: string; title: string; rent: number } }) {
  const t = useTranslations("ai.agent");
  const ta = useTranslations("ai");
  const [scenario, setScenario] = useState<"honest" | "scammer">("honest");
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState(-1);
  const [draft, setDraft] = useState<Turn | null>(null);
  const [edited, setEdited] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showOrig, setShowOrig] = useState(false);
  const cancel = useRef(false);

  async function call(step: string, transcript: Turn[]) {
    const r = await fetch("/api/ai/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step, listingId: listing.id, locale, scenario, transcript }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "generic");
    return j;
  }
  const fail = (e: unknown) => {
    const code = (e as Error).message;
    setErr(ta(`error.${["limit", "login"].includes(code) ? code : "generic"}`));
    setPhase("error");
  };

  async function makeDraft() {
    setPhase("drafting");
    setErr(null);
    try {
      const j = await call("draft", []);
      setDraft(j.turn);
      setEdited(false);
      setPhase("draft");
    } catch (e) {
      fail(e);
    }
  }

  async function approve() {
    if (!draft) return;
    cancel.current = false;
    const first: Turn = { ...draft, translation: edited ? null : draft.translation };
    let transcript: Turn[] = [first];
    setTurns(transcript);
    setPhase("running");
    setStage(0);
    try {
      for (let round = 0; round < 6 && !cancel.current; round++) {
        // waiting window: tenants answer slowly – shortened for the demo
        setStage(round === 0 ? 1 : 2);
        setStatus(t("waiting"));
        await sleep(1200);
        const reply = await call("tenant", transcript);
        transcript = [...transcript, reply.turn];
        setTurns(transcript);
        setStatus(t("thinking"));
        const next = await call("next", transcript);
        if (next.done) {
          if (next.stopped) setStopped(true);
          break;
        }
        await sleep(600);
        transcript = [...transcript, next.turn];
        setTurns(transcript);
      }
      setStage(3);
      setStatus(t("writingReport"));
      const r = await call("report", transcript);
      setReport(r.report);
      setStage(4);
      setStatus(null);
      setPhase("report");
    } catch (e) {
      fail(e);
    }
  }

  function reset() {
    cancel.current = true;
    setPhase("idle");
    setStage(-1);
    setDraft(null);
    setTurns([]);
    setReport(null);
    setStopped(false);
    setStatus(null);
    setErr(null);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* pipeline progress */}
      <ol className="grid grid-cols-5 gap-1 text-center text-[11px] sm:text-xs">
        {STAGES.map((s, i) => (
          <li key={s} className={`rounded-lg px-1 py-2 ${i < stage || phase === "report" ? "bg-teal-700 text-white" : i === stage ? "bg-teal-100 font-semibold text-teal-900 ring-1 ring-teal-400" : "bg-stone-100 text-stone-500"}`}>
            {i + 4}. {t(`stage.${s}`)}
          </li>
        ))}
      </ol>

      {phase === "idle" && (
        <div className="card flex flex-col gap-4 p-5">
          <div>
            <span className="mb-1 block text-sm font-medium">{t("scenario")}</span>
            <div className="flex flex-wrap gap-1.5">
              {(["honest", "scammer"] as const).map((s) => (
                <button key={s} type="button" onClick={() => setScenario(s)} aria-pressed={scenario === s}
                  className={`rounded-full border px-3 py-1 text-sm ${scenario === s ? "border-teal-700 bg-teal-700 text-white" : "border-stone-300 bg-white"}`}>
                  {s === "honest" ? "🏠" : "🎭"} {t(`scenarioOpt.${s}`)}
                </button>
              ))}
            </div>
            <p className="hint mt-1">{t("scenarioHint")}</p>
          </div>
          <button onClick={makeDraft} className="btn-primary py-3">🤖 {t("start")}</button>
        </div>
      )}

      {phase === "drafting" && <Busy text={t("drafting")} />}

      {phase === "draft" && draft && (
        <div className="card flex flex-col gap-3 p-5">
          <h3 className="font-semibold">✍️ {t("draftTitle")}</h3>
          <p className="hint">{t("draftHint")}</p>
          <textarea value={draft.text} onChange={(e) => { setDraft({ ...draft, text: e.target.value }); setEdited(true); }} rows={5} className="input" />
          {draft.translation && !edited && <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600">🌐 {draft.translation}</p>}
          <div className="flex flex-wrap gap-2">
            <button onClick={approve} className="btn-primary">✅ {t("approve")}</button>
            <button onClick={makeDraft} className="btn">↻ {t("redraft")}</button>
          </div>
        </div>
      )}

      {turns.length > 0 && (
        <div className="card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">💬 {t("chatTitle")}</h3>
            <label className="flex items-center gap-1.5 text-xs text-stone-600">
              <input type="checkbox" checked={showOrig} onChange={(e) => setShowOrig(e.target.checked)} /> {t("showOriginal")}
            </label>
          </div>
          <p className="mb-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">🎭 {t("simNotice")}</p>
          <div className="flex flex-col gap-2">
            {turns.map((m, i) => {
              const mine = m.role === "agent";
              const warn = !mine ? chatWarning(m.text) : null;
              const main = m.translation && !showOrig ? m.translation : m.text;
              return (
                <div key={i} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                  <span className="mb-0.5 text-[11px] text-stone-400">{mine ? `🤖 ${t("agentName")}` : `🏠 ${t("householdName")}`}</span>
                  <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${mine ? "rounded-br-sm bg-teal-700 text-white" : "rounded-bl-sm bg-stone-100"}`}>
                    {main}
                    {m.translation && !showOrig && <div className={`mt-1 text-[11px] ${mine ? "text-teal-100" : "text-stone-400"}`}>🌐 {t("translated")}</div>}
                  </div>
                  {warn && <div className="mt-1 max-w-[85%] rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900">🛡️ {ta(`chatWarn.${warn}`)}</div>}
                </div>
              );
            })}
            {status && (
              <div className="flex items-center gap-2 text-sm text-stone-500">
                <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" />
                {status}
              </div>
            )}
          </div>
          {stopped && <p className="mt-3 rounded-xl bg-red-600 p-3 text-sm font-medium text-white">⛔ {t("stopped")}</p>}
        </div>
      )}

      {err && (
        <div className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {err} <button onClick={reset} className="ml-2 underline">{t("restart")}</button>
        </div>
      )}

      {report && <ReportView report={report} rent={listing.rent} />}
      {phase === "report" && <button onClick={reset} className="btn self-start">↻ {t("restart")}</button>}
    </div>
  );
}

function Busy({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-5 text-teal-900">
      <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" />
      <span>{text}</span>
    </div>
  );
}

const ST = { match: "✅", mismatch: "⚠️", unknown: "❔" } as const;

function ReportView({ report, rent }: { report: Report; rent: number }) {
  const t = useTranslations("ai.agent");
  const bad = report.scam.suspicious;
  return (
    <section className="flex flex-col gap-4">
      <div className={`rounded-2xl p-5 ring-1 ${bad ? "bg-red-50 text-red-950 ring-red-200" : report.fit >= 70 ? "bg-emerald-50 text-emerald-950 ring-emerald-200" : "bg-amber-50 text-amber-950 ring-amber-200"}`}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold">📋 {t("reportTitle")}</h3>
          <div className="text-right">
            <div className="text-3xl font-bold">{report.fit}</div>
            <div className="text-xs opacity-70">{t("fit")}</div>
          </div>
        </div>
        {report.verdict && <p className="mt-2">{report.verdict}</p>}
        {bad && <p className="mt-2 font-medium">⛔ {report.scam.reason ?? t("scamDefault")}</p>}
      </div>

      <div className="card p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-stone-500">
              <th className="pb-2">{t("topic")}</th>
              <th className="pb-2">{t("householdSaid")}</th>
              <th className="pb-2 text-right">{t("status")}</th>
            </tr>
          </thead>
          <tbody>
            {report.topics.map((x) => (
              <tr key={x.topic} className="border-t border-stone-100 align-top">
                <td className="py-2 pr-2 font-medium">{t(`topics.${x.topic}`)}</td>
                <td className="py-2 pr-2">
                  {x.household}
                  {x.note && <div className="text-xs text-stone-500">{x.note}</div>}
                </td>
                <td className="whitespace-nowrap py-2 text-right">{ST[x.status]} {t(`st.${x.status}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint mt-2">ℹ️ {t("selfDescribed")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {report.risks.length > 0 && (
          <div className="card p-4 text-sm">
            <h4 className="mb-2 font-semibold">⚠️ {t("risks")}</h4>
            <ul className="flex list-disc flex-col gap-1 pl-5">{report.risks.map((r, i) => <li key={i}>{r}</li>)}</ul>
          </div>
        )}
        {report.unknowns.length > 0 && (
          <div className="card p-4 text-sm">
            <h4 className="mb-2 font-semibold">❔ {t("unknowns")}</h4>
            <ul className="flex list-disc flex-col gap-1 pl-5">{report.unknowns.map((r, i) => <li key={i}>{r}</li>)}</ul>
          </div>
        )}
      </div>

      {report.nextStep && <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-950">👉 {report.nextStep}</p>}

      {report.alternatives.length > 0 && (
        <div className="card p-4">
          <h4 className="mb-2 font-semibold">🔁 {t("fallbackTitle")}</h4>
          <ul className="flex flex-col gap-2 text-sm">
            {report.alternatives.map((a) => (
              <li key={a.id}>
                <Link href={`/ai/agent?listing=${a.id}`} className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 p-3 hover:bg-stone-100">
                  <span>
                    <span className="font-medium">{a.kind === "nextBest" ? t("nextBest") : t("tradeOff", { diff: (a.rent - rent).toLocaleString() })}</span>
                    <span className="block text-stone-600">{a.title} · {a.district} · NT${a.rent.toLocaleString()}</span>
                  </span>
                  {a.score !== null && <span className="chip bg-teal-700 font-semibold text-white">{a.score}%</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
