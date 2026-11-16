import { getTranslations, setRequestLocale } from "next-intl/server";
import Link from "next/link";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-16">
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <p className="text-lg">{t("tagline")}</p>
      <p className="text-sm text-stone-500">{t("status")}</p>
      <p className="text-sm">
        <Link href="/" locale="zh-TW" className="underline">繁體中文</Link>
        {" · "}
        <Link href="/" locale="en" className="underline">English</Link>
      </p>
    </main>
  );
}
