import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth";
import VerifyFlow from "@/components/verify/VerifyFlow";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "verify" }))("title"), robots: { index: false } };
}

// Identity verification – part of the sign-up flow (welcome → profile → verify) and reachable from the profile.
export default async function VerifyPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const t = await getTranslations("verify");
  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="mt-1 mb-6 text-stone-600">{t("intro")}</p>
      <VerifyFlow avatarUrl={user.avatarUrl} verified={!!user.verifiedPhotoAt} next={safeNext} />
      {!user.verifiedPhotoAt && (
        <p className="mt-4 text-center text-sm">
          <Link href={safeNext ?? "/"} className="text-stone-500 underline">{t("skip")}</Link>
        </p>
      )}
      <div className="mt-8 rounded-2xl bg-stone-100 p-4 text-sm text-stone-700">
        <div className="mb-1 font-semibold">🔒 {t("privacyTitle")}</div>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>{t("privacy1")}</li>
          <li>{t("privacy2")}</li>
          <li>{t("privacy3")}</li>
        </ul>
      </div>
    </main>
  );
}
