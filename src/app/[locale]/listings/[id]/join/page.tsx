import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { joinAsFlatmate } from "@/app/actions/listing";

export const metadata = { robots: { index: false } };

export default async function Join({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ code?: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { code = "" } = await searchParams;
  const l = await db.listing.findUnique({ where: { id }, include: { owner: { select: { name: true } } } });
  if (!l || l.flatmateInvite !== code) notFound();
  const user = await getUser();
  const t = await getTranslations("join");
  return (
    <main className="mx-auto max-w-md px-4 py-12 text-center">
      <h1 className="mb-2 text-2xl font-bold">{t("title")}</h1>
      <p className="mb-6 text-stone-600">{t("text", { owner: l.owner.name, title: l.title })}</p>
      {user ? (
        <form action={joinAsFlatmate}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="code" value={code} />
          <button className="btn-primary w-full">{t("button")}</button>
        </form>
      ) : (
        <Link href="/login" className="btn-primary w-full">{t("login")}</Link>
      )}
      <p className="hint mt-4">{t("hint")}</p>
    </main>
  );
}
