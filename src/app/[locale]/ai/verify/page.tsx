import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth";
import PhotoVerify from "@/components/ai/PhotoVerify";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "ai.verify" }))("title"), robots: { index: false } };
}

export default async function VerifyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const t = await getTranslations("ai.verify");
  const ta = await getTranslations("ai");
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/ai" className="text-sm text-teal-700 underline">← {ta("backToHub")}</Link>
      <div className="mb-6 mt-3">
        <span className="chip bg-blue-50 font-medium text-blue-800">📷 AI · computer vision</span>
        <h1 className="mt-2 text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-stone-600">{t("intro")}</p>
      </div>
      {user.verifiedPhotoAt && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">✅ {t("already")}</p>}
      {user.avatarUrl ? (
        <PhotoVerify avatarUrl={user.avatarUrl} already={!!user.verifiedPhotoAt} />
      ) : (
        <div className="card p-5">
          <p className="mb-3">{t("needPhoto")}</p>
          <Link href="/profile" className="btn-primary">{t("addPhoto")}</Link>
        </div>
      )}
      <div className="card mt-6 p-4 text-sm">
        <h2 className="mb-2 font-semibold">🔒 {t("privacyTitle")}</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-stone-700">
          <li>{t("privacy1")}</li>
          <li>{t("privacy2")}</li>
          <li>{t("privacy3")}</li>
          <li>{t("privacy4")}</li>
        </ul>
      </div>
    </main>
  );
}
