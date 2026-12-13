import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ActionLadder } from "@/components/ai/SafetyChecker";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "ai.hub" }))("title") };
}

const TOOLS = [
  { key: "match", href: "/match", icon: "✨", tag: "NLP · ranking", color: "from-teal-50 to-emerald-50" },
  { key: "agent", href: "/ai/agent", icon: "🤖", tag: "LLM agents", color: "from-violet-50 to-fuchsia-50" },
  { key: "check", href: "/ai/check", icon: "🛡️", tag: "Rules + LLM", color: "from-red-50 to-orange-50" },
  { key: "lease", href: "/ai/lease", icon: "📑", tag: "NLP · translation", color: "from-amber-50 to-yellow-50" },
  { key: "verify", href: "/ai/verify", icon: "📷", tag: "Computer vision", color: "from-sky-50 to-blue-50" },
] as const;

const PROBLEMS = ["language", "scams", "unknown", "lonely"] as const;
const STEPS = ["fetch", "fuse", "rank", "contact", "wait", "probe", "decide", "fallback"] as const;
const STEP_KIND: Record<(typeof STEPS)[number], "data" | "user" | "out" | "loop"> = {
  fetch: "data", fuse: "data", rank: "user", contact: "out", wait: "out", probe: "out", decide: "user", fallback: "loop",
};
const KIND_STYLE = { data: "bg-sky-50 ring-sky-200", user: "bg-teal-50 ring-teal-200", out: "bg-violet-50 ring-violet-200", loop: "bg-amber-50 ring-amber-200" };
const PRINCIPLES = ["human", "transparent", "privacy", "fair", "honest"] as const;

export default async function AiHub({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("ai.hub");

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-8">
      <section className="rounded-3xl bg-gradient-to-br from-teal-700 to-emerald-700 p-6 text-white sm:p-10">
        <span className="chip bg-white/15 text-white">🌏 {t("eyebrow")}</span>
        <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{t("title")}</h1>
        <p className="mt-3 max-w-2xl text-teal-50">{t("lead")}</p>
        <div className="mt-5 flex flex-wrap gap-2 text-xs">
          <span className="chip bg-white/15 text-white">SDG 10 · {t("sdg10")}</span>
          <span className="chip bg-white/15 text-white">SDG 11 · {t("sdg11")}</span>
          <span className="chip bg-white/15 text-white">SDG 3 · {t("sdg3")}</span>
        </div>
      </section>

      <section>
        <h2 className="mb-1 text-xl font-bold">{t("problemTitle")}</h2>
        <p className="mb-4 text-stone-600">{t("problemText")}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PROBLEMS.map((p) => (
            <div key={p} className="card p-4">
              <div className="text-2xl">{t(`problem.${p}.icon`)}</div>
              <div className="mt-1 font-semibold">{t(`problem.${p}.title`)}</div>
              <p className="mt-1 text-sm text-stone-600">{t(`problem.${p}.text`)}</p>
              <p className="mt-2 text-sm font-medium text-teal-800">→ {t(`problem.${p}.ai`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 text-xl font-bold">{t("toolsTitle")}</h2>
        <p className="mb-4 text-stone-600">{t("toolsText")}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((x) => (
            <Link key={x.key} href={x.href} className={`card flex flex-col gap-1 bg-gradient-to-br p-5 transition hover:shadow-md ${x.color}`}>
              <div className="flex items-center justify-between">
                <span className="text-3xl">{x.icon}</span>
                <span className="chip bg-white/80">{x.tag}</span>
              </div>
              <div className="mt-2 font-semibold">{t(`tool.${x.key}.title`)}</div>
              <p className="text-sm text-stone-700">{t(`tool.${x.key}.text`)}</p>
              <span className="mt-2 text-sm font-medium text-teal-800">{t("open")} →</span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 text-xl font-bold">{t("pipelineTitle")}</h2>
        <p className="mb-4 text-stone-600">{t("pipelineText")}</p>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s} className={`rounded-2xl p-4 ring-1 ${KIND_STYLE[STEP_KIND[s]]}`}>
              <div className="text-xs font-semibold text-stone-500">{i + 1}</div>
              <div className="font-semibold">{t(`step.${s}.title`)}</div>
              <p className="mt-1 text-sm text-stone-700">{t(`step.${s}.text`)}</p>
              <p className="mt-1 text-xs text-stone-500">{t(`step.${s}.status`)}</p>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {(["data", "user", "out", "loop"] as const).map((k) => (
            <span key={k} className={`chip ring-1 ${KIND_STYLE[k]}`}>{t(`legend.${k}`)}</span>
          ))}
        </div>
        <p className="mt-3 rounded-xl bg-stone-100 p-3 text-sm text-stone-700">🧭 {t("orchestrator")}</p>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-1 text-xl font-bold">{t("safetyTitle")}</h2>
          <p className="mb-4 text-stone-600">{t("safetyText")}</p>
          <ActionLadder />
        </div>
        <div>
          <h2 className="mb-1 text-xl font-bold">{t("principlesTitle")}</h2>
          <p className="mb-4 text-stone-600">{t("principlesText")}</p>
          <ul className="flex flex-col gap-2">
            {PRINCIPLES.map((p) => (
              <li key={p} className="card p-4 text-sm">
                <div className="font-semibold">{t(`principle.${p}.title`)}</div>
                <div className="mt-0.5 text-stone-600">{t(`principle.${p}.text`)}</div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
