import { getTranslations, setRequestLocale } from "next-intl/server";
import { confirmEdu } from "@/app/actions/account";

export const metadata = { robots: { index: false } };

export default async function VerifyEdu({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ token?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { token = "" } = await searchParams;
  const t = await getTranslations("settings");
  return (
    <main className="mx-auto max-w-sm px-4 py-16 text-center">
      <h1 className="mb-6 text-2xl font-bold">{t("eduConfirmTitle")}</h1>
      <form action={confirmEdu}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="token" value={token} />
        <button className="btn-primary w-full">{t("eduConfirmButton")}</button>
      </form>
    </main>
  );
}
