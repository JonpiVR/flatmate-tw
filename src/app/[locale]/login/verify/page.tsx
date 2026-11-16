import { getTranslations, setRequestLocale } from "next-intl/server";
import { verifyLogin } from "../actions";

// The link only opens this page; logging in needs a click, so email link scanners can't use up the token.
export default async function VerifyPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { token = "" } = await searchParams;
  const t = await getTranslations("login");
  return (
    <main className="mx-auto max-w-sm px-4 py-16 text-center">
      <h1 className="mb-6 text-2xl font-bold">{t("confirmTitle")}</h1>
      <form action={verifyLogin}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="token" value={token} />
        <button className="btn-primary w-full">{t("confirmButton")}</button>
      </form>
    </main>
  );
}
