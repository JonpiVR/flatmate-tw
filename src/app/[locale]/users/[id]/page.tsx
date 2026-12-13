import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import Avatar from "@/components/Avatar";
import ProfileFacts from "@/components/ProfileFacts";
import VerifiedBadges from "@/components/VerifiedBadges";
import ReportButton from "@/components/ReportButton";
import ListingCard from "@/components/ListingCard";
import { listingCardInclude } from "@/lib/listings";
import { iBlocked } from "@/lib/blocks";
import BlockButton from "@/components/BlockButton";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await db.user.findUnique({ where: { id }, select: { name: true } });
  return { title: u?.name ?? "", robots: { index: false } };
}

export default async function UserPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await db.user.findUnique({
    where: { id },
    include: {
      profile: true,
      listings: { where: { status: "active" }, include: listingCardInclude, orderBy: { createdAt: "desc" } },
    },
  });
  if (!user || user.bannedAt) notFound();
  const me = await getUser();
  const t = await getTranslations("profile");
  const o = await getTranslations("opt");
  const { saved } = await searchParams;
  const p = user.profile;
  const isMe = me?.id === user.id;
  const blockedByMe = !!me && !isMe && (await iBlocked(me.id, user.id));
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      {saved && <p className="mb-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{t("saved")}</p>}
      <div className="card p-5">
        <div className="flex items-center gap-4">
          <Avatar url={user.avatarUrl} name={user.name} size={80} />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold">{user.name}</h1>
            <p className="text-sm text-stone-600">
              {[p?.birthYearRange && o(`age.${p.birthYearRange}`), p?.occupation, p?.school].filter(Boolean).join(" · ")}
            </p>
            <div className="mt-1">
              <VerifiedBadges edu={user.verifiedEduEmail} phone={user.verifiedPhone} line={!!user.lineId} photo={!!user.verifiedPhotoAt} />
            </div>
          </div>
        </div>
        {p?.bio && <p className="mt-4 whitespace-pre-line">{p.bio}</p>}
        <div className="mt-5">
          {p ? <ProfileFacts p={p} /> : <p className="text-sm text-stone-500">{t("empty")}</p>}
        </div>
        <div className="mt-5 flex items-center justify-between">
          {isMe ? <Link href="/profile" className="btn text-sm">{t("edit")}</Link> : <span />}
          {!isMe && (
            <div className="flex items-center gap-4">
              {me && <BlockButton userId={user.id} blocked={blockedByMe} locale={locale} back={`/${locale}/users/${user.id}`} />}
              <ReportButton type="user" id={user.id} />
            </div>
          )}
        </div>
      </div>
      {user.listings.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold">{t("listings")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {user.listings.map((l) => <ListingCard key={l.id} l={l} locale={locale} />)}
          </div>
        </section>
      )}
    </main>
  );
}
