import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { LINE_LOGIN_ENABLED, PUSH_ENABLED } from "@/lib/config";
import { deleteAccount, setEmailNotify } from "@/app/actions/account";
import EduForm from "@/components/EduForm";
import PushToggle from "@/components/PushToggle";
import { db } from "@/lib/db";
import BlockButton from "@/components/BlockButton";
import Avatar from "@/components/Avatar";
import { Link } from "@/i18n/navigation";

export const metadata = { robots: { index: false } };

export default async function Settings({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ saved?: string; edu?: string; confirm?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const t = await getTranslations("settings");
  const sp = await searchParams;
  const tb = await getTranslations("block");
  const tai = await getTranslations("ai");
  const blocks = await db.block.findMany({ where: { blockerId: user.id }, include: { blocked: { select: { id: true, name: true, avatarUrl: true } } } });
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      {sp.saved && <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{t("saved")}</p>}
      {sp.edu === "ok" && <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{t("eduOk")}</p>}
      {sp.edu === "expired" && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{t("eduExpired")}</p>}

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="font-semibold">{t("account")}</h2>
        <p className="text-sm">{t("email")}: <span className="font-medium">{user.email ?? "–"}</span></p>
        <p className="text-sm">
          LINE: <span className="font-medium">{user.lineId ? t("connected") : t("notConnected")}</span>
          {!user.lineId && LINE_LOGIN_ENABLED && (
            <a href={`/api/auth/line/start?locale=${locale}`} className="ml-2 text-teal-700 underline">{t("connectLine")}</a>
          )}
        </p>
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="font-semibold">{t("verification")}</h2>
        {user.verifiedEduEmail ? (
          <p className="text-sm text-blue-800">✓ {t("eduVerified", { email: user.eduEmail ?? "" })}</p>
        ) : (
          <>
            <p className="hint">{t("eduHint")}</p>
            <EduForm locale={locale} />
          </>
        )}
        {user.verifiedPhotoAt ? (
          <p className="text-sm text-sky-800">📷 {tai("verify.settingsDone")}</p>
        ) : (
          <Link href="/ai/verify" className="btn self-start text-sm">📷 {tai("verify.settingsCta")}</Link>
        )}
        <p className="hint">{t("phoneSoon")}</p>
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="font-semibold">{t("notifications")}</h2>
        <form action={setEmailNotify} className="flex items-center justify-between gap-3">
          <input type="hidden" name="locale" value={locale} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="notifyEmail" defaultChecked={user.notifyEmail} className="h-4 w-4 accent-teal-700" />
            {t("emailNotify")}
          </label>
          <button className="btn text-sm">{t("save")}</button>
        </form>
        {PUSH_ENABLED && <PushToggle publicKey={process.env.VAPID_PUBLIC_KEY!} />}
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="font-semibold">{tb("settingsTitle")}</h2>
        {blocks.length === 0 && <p className="hint">{tb("none")}</p>}
        {blocks.map((b) => (
          <div key={b.blockedId} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm"><Avatar url={b.blocked.avatarUrl} name={b.blocked.name} size={28} />{b.blocked.name}</span>
            <BlockButton userId={b.blockedId} blocked locale={locale} back={`/${locale}/settings`} />
          </div>
        ))}
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <h2 className="font-semibold">{t("privacy")}</h2>
        <a href="/api/me/export" className="btn self-start text-sm">{t("export")}</a>
        <form action={deleteAccount} className="mt-3 flex flex-col gap-2 border-t border-stone-100 pt-3">
          <input type="hidden" name="locale" value={locale} />
          <p className="text-sm text-red-700">{t("deleteWarning")}</p>
          <input name="confirm" placeholder="DELETE" className="input max-w-48" autoComplete="off" />
          {sp.confirm && <p className="text-sm text-red-600">{t("deleteConfirm")}</p>}
          <button className="btn-danger self-start text-sm">{t("delete")}</button>
        </form>
      </section>
    </main>
  );
}
