import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { listingCardInclude, listingCompat } from "@/lib/listings";
import { DISTRICTS } from "@/lib/districts";
import ListingCard from "@/components/ListingCard";
import { hiddenUserIds } from "@/lib/blocks";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const me = await getUser();
  const seeker = me ? { id: me.id, profile: await db.profile.findUnique({ where: { userId: me.id } }) } : null;
  const latest = await db.listing.findMany({
    where: { status: "active", owner: { bannedAt: null }, ownerId: { notIn: await hiddenUserIds(me?.id) } },
    include: listingCardInclude,
    orderBy: { createdAt: "desc" },
    take: 6,
  });
  const name = (d: { zh: string; en: string }) => (locale === "en" ? d.en : d.zh);
  const popular = ["daan", "zhongzheng", "wenshan", "xinyi", "zhongshan", "yonghe"];

  return (
    <main>
      <section className="bg-gradient-to-b from-teal-700 to-teal-800 text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 md:py-20">
          <h1 className="max-w-2xl text-3xl font-bold leading-tight md:text-5xl">{t("heroTitle")}</h1>
          <p className="mt-3 max-w-xl text-teal-50 md:text-lg">{t("heroText")}</p>
          <form action={`/${locale}/search`} method="get" className="mt-6 flex max-w-xl flex-col gap-2 rounded-2xl bg-white p-2 sm:flex-row">
            <select name="district" defaultValue="" className="input border-0 text-stone-900">
              <option value="">{t("anyDistrict")}</option>
              {DISTRICTS.map((d) => (
                <option key={d.id} value={d.id}>{name(d)}</option>
              ))}
            </select>
            <input name="max" inputMode="numeric" placeholder={t("maxRent")} className="input border-0 text-stone-900" />
            <button className="btn-primary shrink-0 px-6">{t("searchButton")}</button>
          </form>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {popular.map((id) => {
              const d = DISTRICTS.find((x) => x.id === id)!;
              return (
                <Link key={id} href={`/search?district=${id}`} className="rounded-full bg-white/15 px-3 py-1 hover:bg-white/25">
                  {name(d)}
                </Link>
              );
            })}
          </div>
          <div className="mt-8">
            <Link href="/listings/new" className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 font-semibold text-white hover:bg-orange-600">
              {t("offerCta")} →
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-bold">{t("latest")}</h2>
          <Link href="/search" className="text-sm text-teal-700 underline">{t("seeAll")}</Link>
        </div>
        {latest.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((l) => (
              <ListingCard key={l.id} l={l} compat={listingCompat(l, seeker)} locale={locale} />
            ))}
          </div>
        ) : (
          <div className="card p-8 text-center">
            <p className="mb-3 text-stone-600">{t("empty")}</p>
            <Link href="/listings/new" className="btn-primary">{t("beFirst")}</Link>
          </div>
        )}
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-6">
        <h2 className="mb-4 text-xl font-bold">{t("howTitle")}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {(["profile", "match", "chat"] as const).map((k, i) => (
            <div key={k} className="card p-5">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 font-bold text-teal-800">{i + 1}</div>
              <h3 className="font-semibold">{t(`how.${k}.title`)}</h3>
              <p className="mt-1 text-sm text-stone-600">{t(`how.${k}.text`)}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="card p-5">
            <h3 className="font-semibold">{t("badgesTitle")}</h3>
            <p className="mt-1 text-sm text-stone-600">{t("badgesText")}</p>
          </div>
          <div className="card p-5">
            <h3 className="font-semibold">{t("safetyTitle")}</h3>
            <p className="mt-1 text-sm text-stone-600">{t("safetyText")}</p>
            <Link href="/safety" className="mt-2 inline-block text-sm text-teal-700 underline">{t("safetyLink")}</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
