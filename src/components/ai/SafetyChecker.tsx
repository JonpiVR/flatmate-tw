"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { EXAMPLES } from "./examples";

type Kind = "listing" | "profile" | "message";
type Result = {
  level: "low" | "medium" | "high";
  score: number;
  ruleScore: number;
  aiScore: number | null;
  summary: string | null;
  flags: { title: string; evidence: string; why: string }[];
  questions: string[];
  advice: string[];
  signals: { id: string; positive: boolean; evidence?: string }[];
  usedAi: boolean;
};

const LEVEL_STYLE = {
  low: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  medium: "bg-amber-50 text-amber-900 ring-amber-200",
  high: "bg-red-50 text-red-900 ring-red-200",
} as const;
const LEVEL_ICON = { low: "✅", medium: "⚠️", high: "⛔" } as const;

export default function SafetyChecker({ locale, listing }: { locale: string; listing?: { id: string; title: string } }) {
  const t = useTranslations("ai.check");
  const ta = useTranslations("ai");
  const [kind, setKind] = useState<Kind>("listing");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [useListing, setUseListing] = useState(!!listing);

  async function run() {
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      const r = await fetch("/api/ai/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(useListing && listing ? { kind: "listing", listingId: listing.id, locale } : { kind, text, locale }),
      });
      const j = await r.json();
      if (!r.ok) setErr(ta(`error.${["limit", "short", "login"].includes(j.error) ? j.error : "generic"}`));
      else setRes(j.result);
    } catch {
      setErr(ta("error.generic"));
    } finally {
      setBusy(false);
    }
  }

  const ex = EXAMPLES[locale === "en" ? "en" : "zh"];

  return (
    <div className="flex flex-col gap-5">
      <div className="card flex flex-col gap-4 p-5">
        {listing && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setUseListing(true)} className={`rounded-full border px-3 py-1 text-sm ${useListing ? "border-teal-700 bg-teal-700 text-white" : "border-stone-300"}`}>
              🏠 {t("thisListing")}: {listing.title.slice(0, 40)}
            </button>
            <button type="button" onClick={() => setUseListing(false)} className={`rounded-full border px-3 py-1 text-sm ${!useListing ? "border-teal-700 bg-teal-700 text-white" : "border-stone-300"}`}>
              ✍️ {t("pasteOwn")}
            </button>
          </div>
        )}
        {!useListing && (
          <>
            <div>
              <span className="mb-1 block text-sm font-medium">{t("whatTitle")}</span>
              <div className="flex flex-wrap gap-1.5">
                {(["listing", "profile", "message"] as const).map((k) => (
                  <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
                    className={`rounded-full border px-3 py-1 text-sm ${kind === k ? "border-teal-700 bg-teal-700 text-white" : "border-stone-300 bg-white hover:border-teal-500"}`}>
                    {t(`kind.${k}`)}
                  </button>
                ))}
              </div>
            </div>
            <label className="label">
              {t("textLabel")}
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} maxLength={6000} className="input font-normal" placeholder={t("textPh")} />
              <span className="hint">{t("textHint")}</span>
            </label>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-stone-500">{t("examples")}:</span>
              <button type="button" className="chip hover:bg-red-100" onClick={() => { setKind("listing"); setText(ex.scamListing); }}>⛔ {t("exScam")}</button>
              <button type="button" className="chip hover:bg-emerald-100" onClick={() => { setKind("listing"); setText(ex.goodListing); }}>✅ {t("exGood")}</button>
              <button type="button" className="chip hover:bg-amber-100" onClick={() => { setKind("profile"); setText(ex.fakeProfile); }}>👤 {t("exProfile")}</button>
              <button type="button" className="chip hover:bg-amber-100" onClick={() => { setKind("message"); setText(ex.scamMessage); }}>💬 {t("exMessage")}</button>
            </div>
          </>
        )}
        <button onClick={run} disabled={busy || (!useListing && text.trim().length < 20)} className="btn-primary py-3">
          {busy ? t("checking") : `🛡️ ${t("run")}`}
        </button>
        {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{err}</p>}
      </div>

      {busy && <Spinner text={t("checkingLong")} />}
      {res && <ResultView res={res} />}
    </div>
  );
}

function Spinner({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-5 text-teal-900">
      <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" />
      <span>{text}</span>
    </div>
  );
}

function ResultView({ res }: { res: Result }) {
  const t = useTranslations("ai.check");
  return (
    <section className="flex flex-col gap-4">
      <div className={`rounded-2xl p-5 ring-1 ${LEVEL_STYLE[res.level]}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="text-lg font-bold">{LEVEL_ICON[res.level]} {t(`level.${res.level}`)}</div>
          <div className="text-right">
            <div className="text-3xl font-bold">{res.score}</div>
            <div className="text-xs opacity-70">{t("riskScore")}</div>
          </div>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/70">
          <div className={`h-full ${res.level === "high" ? "bg-red-600" : res.level === "medium" ? "bg-amber-500" : "bg-emerald-600"}`} style={{ width: `${Math.max(4, res.score)}%` }} />
        </div>
        {res.summary && <p className="mt-3">{res.summary}</p>}
        <p className="mt-2 text-xs opacity-70">
          {t("scoreParts", { rules: res.ruleScore, ai: res.aiScore ?? "–" })}
          {!res.usedAi && ` · ${t("rulesOnly")}`}
        </p>
      </div>

      {res.signals.length > 0 && (
        <div className="card p-4">
          <h3 className="mb-2 font-semibold">{t("signalsTitle")}</h3>
          <ul className="flex flex-col gap-1.5 text-sm">
            {res.signals.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span>{s.positive ? "🟢" : "🔴"}</span>
                <span>
                  <span className="font-medium">{t(`signal.${s.id}`)}</span>
                  {s.evidence && <span className="text-stone-500"> – „{s.evidence}“</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="hint mt-2">{t("signalsHint")}</p>
        </div>
      )}

      {res.flags.length > 0 && (
        <div className="card p-4">
          <h3 className="mb-2 font-semibold">🤖 {t("flagsTitle")}</h3>
          <ul className="flex flex-col gap-3 text-sm">
            {res.flags.map((f, i) => (
              <li key={i} className="rounded-xl bg-stone-50 p-3">
                <div className="font-medium">⚑ {f.title}</div>
                {f.evidence && <div className="mt-1 text-stone-500">„{f.evidence}“</div>}
                {f.why && <div className="mt-1">{f.why}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {res.questions.length > 0 && (
          <div className="card p-4 text-sm">
            <h3 className="mb-2 font-semibold">💬 {t("questionsTitle")}</h3>
            <ul className="flex list-disc flex-col gap-1 pl-5">{res.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
          </div>
        )}
        {res.advice.length > 0 && (
          <div className="card p-4 text-sm">
            <h3 className="mb-2 font-semibold">🛡️ {t("adviceTitle")}</h3>
            <ul className="flex list-disc flex-col gap-1 pl-5">{res.advice.map((q, i) => <li key={i}>{q}</li>)}</ul>
          </div>
        )}
      </div>

      <ActionLadder level={res.level} />
    </section>
  );
}

/** What Flatmate does at each risk level – the current level is highlighted. */
export function ActionLadder({ level }: { level?: "low" | "medium" | "high" }) {
  const t = useTranslations("ai.actions");
  const steps = ["low", "medium", "high", "confirmed"] as const;
  return (
    <div className="card p-4">
      <h3 className="mb-1 font-semibold">⚖️ {t("title")}</h3>
      <p className="hint mb-3">{t("intro")}</p>
      <ol className="flex flex-col gap-2">
        {steps.map((s) => {
          const on = s === level;
          return (
            <li key={s} className={`flex gap-3 rounded-xl p-3 text-sm ${on ? "bg-teal-700 text-white" : "bg-stone-50"}`}>
              <span className="w-28 shrink-0 font-semibold">{t(`${s}.label`)}</span>
              <span>{t(`${s}.text`)}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs text-stone-500">👩‍⚖️ {t("human")}</p>
    </div>
  );
}
