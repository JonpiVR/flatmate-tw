import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { AI_ENABLED } from "@/lib/ai";
import SafetyChecker from "@/components/ai/SafetyChecker";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "ai.check" }))("title"), robots: { index: false } };
}

export default async function CheckPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ listing?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser(locale);
  const t = await getTranslations("ai.check");
  const ta = await getTranslations("ai");
  const { listing: listingId } = await searchParams;
  const listing = listingId ? await db.listing.findUnique({ where: { id: listingId }, select: { id: true, title: true, status: true } }) : null;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/safety" className="text-sm text-teal-700 underline">← {ta("backToHub")}</Link>
      <div className="mb-6 mt-3">
        <span className="chip bg-red-50 font-medium text-red-800">🛡️ Trust &amp; Safety AI</span>
        <h1 className="mt-2 text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-stone-600">{t("intro")}</p>
      </div>
      {!AI_ENABLED && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{ta("aiOff")}</p>}
      <SafetyChecker locale={locale} listing={listing && listing.status !== "removed" ? { id: listing.id, title: listing.title } : undefined} />
    </main>
  );
}
