import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { coverUrl } from "@/lib/listings";
import { logout } from "../login/actions";
import Avatar from "@/components/Avatar";

export const metadata = { robots: { index: false } };

export default async function Me({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ deleted?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const t = await getTranslations("me");
  const tv = await getTranslations("verify");
  const tl = await getTranslations("listing");
  const { deleted } = await searchParams;
  const listings = await db.listing.findMany({
    where: { ownerId: user.id },
    include: { photos: { orderBy: { order: "asc" }, take: 1 }, _count: { select: { conversations: true } } },
    orderBy: { createdAt: "desc" },
  });
  const hasProfile = !!(await db.profile.findUnique({ where: { userId: user.id }, select: { userId: true } }));
  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <div className="mb-6 flex items-center gap-4">
        <Avatar url={user.avatarUrl} name={user.name} size={64} />
        <div>
          <h1 className="text-xl font-bold">{user.name}</h1>
          <Link href={`/users/${user.id}`} className="text-sm text-teal-700 underline">{t("viewProfile")}</Link>
        </div>
      </div>
      {deleted && <p className="mb-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{t("deleted")}</p>}
      {user.verifiedPhotoAt ? (
        <p className="mb-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">📷 {tv("settingsDone")}</p>
      ) : (
        <Link href="/verify?next=/me" className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">
          <span><b>📷 {tv("banner")}</b><br />{tv("bannerText")}</span>
          <span className="shrink-0 font-medium">{tv("bannerCta")} →</span>
        </Link>
      )}
      {!hasProfile && (
        <Link href="/profile" className="mb-4 block rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{t("completeProfile")} →</Link>
      )}

      <div className="mb-8 grid grid-cols-2 gap-2">
        <Link href="/profile" className="btn">{t("editProfile")}</Link>
        <Link href="/settings" className="btn">{t("settings")}</Link>
        <Link href="/messages" className="btn">{t("messages")}</Link>
        {user.role === "admin" ? <Link href="/admin" className="btn">{t("admin")}</Link> : <Link href="/safety" className="btn">{t("safety")}</Link>}
      </div>

      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">{t("myListings")}</h2>
        <Link href="/listings/new" className="text-sm text-teal-700 underline">+ {t("newListing")}</Link>
      </div>
      {listings.length === 0 && <p className="text-sm text-stone-500">{t("noListings")}</p>}
      <ul className="flex flex-col gap-2">
        {listings.map((l) => {
          const cover = coverUrl(l);
          return (
            <li key={l.id} className="card flex items-center gap-3 p-3">
              {cover ? <img src={cover} alt="" className="h-14 w-14 rounded-lg object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-stone-200">🏠</div>}
              <div className="min-w-0 flex-1">
                <Link href={`/listings/${l.id}`} className="block truncate font-medium">{l.title}</Link>
                <div className="text-xs text-stone-500">
                  <span className={`chip mr-1 ${l.status === "active" ? "bg-emerald-50 text-emerald-800" : ""}`}>{tl(`status.${l.status}`)}</span>
                  NT${l.rent.toLocaleString()} · {t("inquiries", { n: l._count.conversations })}
                </div>
              </div>
              <Link href={`/listings/${l.id}/edit`} className="btn shrink-0 px-3 py-1.5 text-sm">{t("manage")}</Link>
            </li>
          );
        })}
      </ul>

      <form action={logout} className="mt-10">
        <input type="hidden" name="locale" value={locale} />
        <button className="text-sm text-stone-500 underline">{t("logout")}</button>
      </form>
    </main>
  );
}
