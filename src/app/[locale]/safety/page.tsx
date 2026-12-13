import { getTranslations, setRequestLocale } from "next-intl/server";
import SafetyTips from "@/components/SafetyTips";
import { Link } from "@/i18n/navigation";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "safety" }))("pageTitle") };
}

export default async function Safety({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("safety");
  const tc = await getTranslations("safetyCenter");
  const sections = ["scams", "viewing", "contract", "sublet", "subsidy"] as const;
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-4 text-2xl font-bold">{t("pageTitle")}</h1>
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {([
          ["/safety/check", "🛡️", "check"],
          ["/safety/lease", "📑", "lease"],
          ["/verify", "📷", "verify"],
        ] as const).map(([href, icon, k]) => (
          <Link key={k} href={href} className="card flex flex-col gap-1 p-4 hover:bg-stone-50">
            <span className="text-2xl">{icon}</span>
            <span className="font-semibold">{tc(`${k}.title`)}</span>
            <span className="text-sm text-stone-600">{tc(`${k}.text`)}</span>
          </Link>
        ))}
      </div>
      <SafetyTips />
      {sections.map((s) => (
        <section key={s} className="mt-6">
          <h2 className="mb-1 font-semibold">{t(`sections.${s}.h`)}</h2>
          <p className="leading-relaxed text-stone-700">{t(`sections.${s}.p`)}</p>
        </section>
      ))}
    </main>
  );
}
