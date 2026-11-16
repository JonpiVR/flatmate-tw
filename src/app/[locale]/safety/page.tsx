import { getTranslations, setRequestLocale } from "next-intl/server";
import SafetyTips from "@/components/SafetyTips";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "safety" }))("pageTitle") };
}

export default async function Safety({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("safety");
  const sections = ["scams", "viewing", "contract", "sublet", "subsidy"] as const;
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-4 text-2xl font-bold">{t("pageTitle")}</h1>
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
