import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import ListingForm from "@/components/ListingForm";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "listingForm" }))("newTitle"), robots: { index: false } };
}

export default async function NewListing({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser(locale);
  const t = await getTranslations("listingForm");
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold">{t("newTitle")}</h1>
      <p className="mb-6 text-stone-600">{t("newIntro")}</p>
      <ListingForm v={{}} locale={locale} />
    </main>
  );
}
