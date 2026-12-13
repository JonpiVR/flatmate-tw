"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { SAMPLE_LEASE } from "./examples";

type Clause = { quote: string; meaning: string; status: "ok" | "check" | "risky"; tip: string | null };
type Result = {
  summary: string | null;
  keyTerms: { label: string; value: string }[];
  clauses: Clause[];
  rights: string[];
  questions: string[];
  riskyCount: number;
};

const STATUS = {
  ok: { icon: "✅", cls: "border-emerald-200 bg-emerald-50/50" },
  check: { icon: "🟡", cls: "border-amber-200 bg-amber-50/60" },
  risky: { icon: "⛔", cls: "border-red-200 bg-red-50/70" },
} as const;

export default function LeaseExplainer({ locale }: { locale: string }) {
  const t = useTranslations("ai.lease");
  const ta = useTranslations("ai");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);

  async function run() {
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      const r = await fetch("/api/ai/lease", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, locale }) });
      const j = await r.json();
      if (!r.ok) setErr(ta(`error.${["limit", "short", "login"].includes(j.error) ? j.error : "generic"}`));
      else setRes(j.result);
    } catch {
      setErr(ta("error.generic"));
    } finally {
      setBusy(false);
    }
  }

  const counts = res ? { ok: res.clauses.filter((c) => c.status === "ok").length, check: res.clauses.filter((c) => c.status === "check").length, risky: res.riskyCount } : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="card flex flex-col gap-4 p-5">
        <label className="label">
          {t("textLabel")}
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} maxLength={10000} className="input font-normal" placeholder={t("textPh")} />
          <span className="hint">{t("textHint")}</span>
        </label>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" className="chip hover:bg-teal-100" onClick={() => setText(SAMPLE_LEASE)}>📄 {t("sample")}</button>
        </div>
        <button onClick={run} disabled={busy || text.trim().length < 50} className="btn-primary py-3">
          {busy ? t("working") : `📑 ${t("run")}`}
        </button>
        {err && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{err}</p>}
      </div>

      {busy && (
        <div className="flex items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-5 text-teal-900">
          <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" />
          <span>{t("workingLong")}</span>
        </div>
      )}

      {res && counts && (
        <section className="flex flex-col gap-4">
          <div className="rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 p-5 ring-1 ring-teal-100">
            <div className="mb-2 flex flex-wrap gap-2 text-sm">
              <span className="chip bg-red-100 text-red-900">⛔ {t("countRisky", { n: counts.risky })}</span>
              <span className="chip bg-amber-100 text-amber-900">🟡 {t("countCheck", { n: counts.check })}</span>
              <span className="chip bg-emerald-100 text-emerald-900">✅ {t("countOk", { n: counts.ok })}</span>
            </div>
            {res.summary && <p className="text-teal-950">{res.summary}</p>}
          </div>

          {res.keyTerms.length > 0 && (
            <div className="card p-4">
              <h3 className="mb-2 font-semibold">{t("keyTerms")}</h3>
              <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {res.keyTerms.map((k, i) => (
                  <div key={i} className="flex justify-between gap-3 border-b border-stone-100 py-2 text-sm">
                    <dt className="text-stone-500">{k.label}</dt>
                    <dd className="text-right font-medium">{k.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="card p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-semibold">{t("clauses")}</h3>
              <label className="flex items-center gap-1.5 text-sm text-stone-600">
                <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />
                {t("onlyProblems")}
              </label>
            </div>
            <ul className="flex flex-col gap-2">
              {res.clauses
                .filter((c) => !onlyProblems || c.status !== "ok")
                .map((c, i) => (
                  <li key={i} className={`rounded-xl border p-3 text-sm ${STATUS[c.status].cls}`}>
                    <div className="flex gap-2">
                      <span>{STATUS[c.status].icon}</span>
                      <div className="min-w-0">
                        {c.quote && <div className="text-stone-500">「{c.quote}」</div>}
                        <div className="mt-0.5">{c.meaning}</div>
                        {c.tip && <div className="mt-1 font-medium">👉 {c.tip}</div>}
                      </div>
                    </div>
                  </li>
                ))}
            </ul>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {res.rights.length > 0 && (
              <div className="card p-4 text-sm">
                <h3 className="mb-2 font-semibold">⚖️ {t("rights")}</h3>
                <ul className="flex list-disc flex-col gap-1 pl-5">{res.rights.map((q, i) => <li key={i}>{q}</li>)}</ul>
              </div>
            )}
            {res.questions.length > 0 && (
              <div className="card p-4 text-sm">
                <h3 className="mb-2 font-semibold">💬 {t("questions")}</h3>
                <ul className="flex list-disc flex-col gap-1 pl-5">{res.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>
              </div>
            )}
          </div>
          <p className="text-xs text-stone-500">{t("disclaimer")}</p>
        </section>
      )}
    </div>
  );
}
