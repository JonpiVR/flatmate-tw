"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { DISTRICTS } from "@/lib/districts";

const MAX_DISTRICTS = 3;

export default function MatchForm({
  locale,
  initial,
}: {
  locale: string;
  initial: { districts: string[]; min?: number; max?: number; from?: string; wishes?: string };
}) {
  const t = useTranslations("match");
  const [sel, setSel] = useState<string[]>(initial.districts);
  const [pending, setPending] = useState(false);
  // Back button / bfcache restores the page with the button still disabled – re-enable it.
  useEffect(() => {
    const reset = () => setPending(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  const name = (d: { zh: string; en: string }) => (locale === "en" ? d.en : d.zh);
  const toggle = (id: string) =>
    setSel((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_DISTRICTS ? cur : [...cur, id]));

  return (
    <form method="get" action="#ai-results" className="card flex flex-col gap-5 p-5" onSubmit={() => setPending(true)}>
      <input type="hidden" name="d" value={sel.join(",")} />
      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-sm font-medium">{t("districts")}</span>
          <span className="hint">{t("districtsHint", { n: sel.length, max: MAX_DISTRICTS })}</span>
        </div>
        {(["taipei", "newtaipei"] as const).map((city) => (
          <div key={city} className="mb-2">
            <div className="mb-1 text-xs text-stone-500">{t(city)}</div>
            <div className="flex flex-wrap gap-1.5">
              {DISTRICTS.filter((d) => d.city === city).map((d) => {
                const on = sel.includes(d.id);
                const disabled = !on && sel.length >= MAX_DISTRICTS;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggle(d.id)}
                    disabled={disabled}
                    aria-pressed={on}
                    className={`rounded-full border px-3 py-1 text-sm transition ${on ? "border-teal-700 bg-teal-700 text-white" : "border-stone-300 bg-white hover:border-teal-500"} ${disabled ? "opacity-40" : ""}`}
                  >
                    {name(d)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="label">
          {t("budgetMax")}
          <input name="max" required inputMode="numeric" pattern="[0-9]*" defaultValue={initial.max ?? ""} placeholder="12000" className="input" />
        </label>
        <label className="label">
          {t("budgetMin")}
          <input name="min" inputMode="numeric" pattern="[0-9]*" defaultValue={initial.min ?? ""} placeholder="–" className="input" />
        </label>
        <label className="label col-span-2 sm:col-span-1">
          {t("moveInBy")}
          <input name="from" type="date" defaultValue={initial.from ?? ""} className="input" />
        </label>
      </div>
      <label className="label">
        {t("wishes")}
        <textarea name="w" rows={2} maxLength={300} defaultValue={initial.wishes ?? ""} placeholder={t("wishesPh")} className="input" />
        <span className="hint">{t("wishesHint")}</span>
      </label>
      <button disabled={pending} className="btn-primary py-3">
        {pending ? t("thinking") : `✨ ${t("submit")}`}
      </button>
    </form>
  );
}
