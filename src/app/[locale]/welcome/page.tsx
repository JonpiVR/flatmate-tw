import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

async function accept(form: FormData) {
  "use server";
  const locale = String(form.get("locale"));
  const user = await requireUser(locale, { allowNoConsent: true });
  const name = String(form.get("name") ?? "").trim().slice(0, 40);
  if (!name || form.get("terms") !== "on") redirect(`/${locale}/welcome?error=1`);
  await db.user.update({ where: { id: user.id }, data: { name, consentAt: new Date(), locale } });
  redirect(`/${locale}/profile?welcome=1`);
}

export default async function Welcome({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale, { allowNoConsent: true });
  if (user.consentAt) redirect(`/${locale}`);
  const t = await getTranslations("welcome");
  const { error } = await searchParams;
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-2 text-2xl font-bold">{t("title")}</h1>
      <p className="mb-6 text-stone-600">{t("intro")}</p>
      <form action={accept} className="flex flex-col gap-4">
        <input type="hidden" name="locale" value={locale} />
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("name")}
          <input name="name" required maxLength={40} defaultValue={user.name} className="input" />
          <span className="text-xs font-normal text-stone-500">{t("nameHint")}</span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="terms" required className="mt-1" />
          <span>
            {t.rich("consent", {
              terms: (c) => <Link href="/terms" className="underline" target="_blank">{c}</Link>,
              privacy: (c) => <Link href="/privacy" className="underline" target="_blank">{c}</Link>,
            })}
          </span>
        </label>
        {error && <p className="text-sm text-red-600">{t("error")}</p>}
        <button className="btn-primary">{t("continue")}</button>
      </form>
    </main>
  );
}
