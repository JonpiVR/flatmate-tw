import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth";
import { AI_ENABLED } from "@/lib/ai";
import LeaseExplainer from "@/components/ai/LeaseExplainer";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "ai.lease" }))("title"), robots: { index: false } };
}

export default async function LeasePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser(locale);
  const t = await getTranslations("ai.lease");
  const ta = await getTranslations("ai");
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/safety" className="text-sm text-teal-700 underline">← {ta("backToHub")}</Link>
      <div className="mb-6 mt-3">
        <span className="chip bg-teal-50 font-medium text-teal-800">📑 AI</span>
        <h1 className="mt-2 text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-stone-600">{t("intro")}</p>
      </div>
      {!AI_ENABLED && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{ta("aiOff")}</p>}
      <LeaseExplainer locale={locale} />
    </main>
  );
}
