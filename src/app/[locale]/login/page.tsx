import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { LINE_LOGIN_ENABLED } from "@/lib/config";
import LoginForm from "./LoginForm";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "login" }))("title"), robots: { index: false } };
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (await getUser()) redirect(`/${locale}`);
  const { error } = await searchParams;
  const t = await getTranslations("login");
  return (
    <main className="mx-auto max-w-sm px-4 py-10">
      <h1 className="mb-1 text-2xl font-bold">{t("title")}</h1>
      <p className="mb-6 text-stone-600">{t("subtitle")}</p>
      {error && (
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error === "banned" ? t("banned") : error === "line" ? t("lineError") : t("expired")}
        </p>
      )}
      {LINE_LOGIN_ENABLED && (
        <>
          <a href={`/api/auth/line/start?locale=${locale}`}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#06C755] px-4 py-3 font-semibold text-white hover:brightness-95">
            {t("withLine")}
          </a>
          <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
            <span className="h-px flex-1 bg-stone-200" />{t("or")}<span className="h-px flex-1 bg-stone-200" />
          </div>
        </>
      )}
      <LoginForm locale={locale} />
      <p className="mt-6 text-xs text-stone-500">{t("noPassword")}</p>
    </main>
  );
}
