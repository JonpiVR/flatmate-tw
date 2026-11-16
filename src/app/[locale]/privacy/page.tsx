import { setRequestLocale } from "next-intl/server";
import { privacy } from "@/content/legal";
import LegalDoc from "@/components/LegalDoc";

const pick = (locale: string) => privacy[locale === "en" ? "en" : "zh-TW"];

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: pick(locale).title };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <LegalDoc doc={pick(locale)} />;
}
