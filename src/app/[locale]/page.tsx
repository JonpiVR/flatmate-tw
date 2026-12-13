import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { coverUrl, listingCardInclude, listingCompat } from "@/lib/listings";
import { DISTRICTS, districtName } from "@/lib/districts";
import { hiddenUserIds } from "@/lib/blocks";
import ListingCard from "@/components/ListingCard";

const UNIS = [
  { key: "ntu", station: "gongguan" },
  { key: "ntnu", station: "guting" },
  { key: "ntust", station: "taipower-building" },
  { key: "nccu", station: "taipei-zoo" },
  { key: "ntut", station: "zhongxiao-xinsheng" },
  { key: "tku", station: "tamsui" },
] as const;

const icons = {
  people: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z",
  badge: "M9 12l2 2 4-4M12 2l2.4 2.2 3.2-.4.7 3.2 2.8 1.6-1.3 3 1.3 3-2.8 1.6-.7 3.2-3.2-.4L12 22l-2.4-2.2-3.2.4-.7-3.2-2.8-1.6 1.3-3-1.3-3 2.8-1.6.7-3.2 3.2.4z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  cap: "M22 10L12 5 2 10l10 5 10-5zM6 12v5c3 2 9 2 12 0v-5",
};
const Icon = ({ d, className = "h-6 w-6" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const tl = await getTranslations("listing");
  const tai = await getTranslations("ai.hub");
  const me = await getUser();
  const seeker = me ? { id: me.id, profile: await db.profile.findUnique({ where: { userId: me.id } }) } : null;
  const where = { status: "active" as const, owner: { bannedAt: null }, ownerId: { notIn: await hiddenUserIds(me?.id) } };
  const [latest, activeCount, districtRows] = await Promise.all([
    db.listing.findMany({ where, include: listingCardInclude, orderBy: { createdAt: "desc" }, take: 6 }),
    db.listing.count({ where }),
    db.listing.findMany({ where, select: { district: true }, distinct: ["district"] }),
  ]);
  const name = (d: { zh: string; en: string }) => (locale === "en" ? d.en : d.zh);
  const popular = ["daan", "zhongzheng", "wenshan", "xinyi", "zhongshan", "yonghe"];
  const preview = latest.slice(0, 3);

  return (
    <main>
      {/* ---------- hero ---------- */}
      <section className="relative overflow-hidden bg-gradient-to-br from-teal-700 via-teal-800 to-emerald-900 text-white">
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-teal-400/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-orange-400/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-[1.1fr_1fr] md:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-teal-50 ring-1 ring-white/20">
              <span className="h-2 w-2 rounded-full bg-orange-400" /> {t("eyebrow")}
            </span>
            <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight md:text-5xl">{t("heroTitle")}</h1>
            <p className="mt-4 max-w-xl text-teal-50/90 md:text-lg">{t("heroText")}</p>
            <form action={`/${locale}/search`} method="get" className="mt-6 flex max-w-xl flex-col gap-2 rounded-2xl bg-white p-2 shadow-xl shadow-teal-950/30 sm:flex-row">
              <select name="district" defaultValue="" className="input border-0 text-stone-900" aria-label={t("anyDistrict")}>
                <option value="">{t("anyDistrict")}</option>
                {DISTRICTS.map((d) => (
                  <option key={d.id} value={d.id}>{name(d)}</option>
                ))}
              </select>
              <input name="max" inputMode="numeric" placeholder={t("maxRent")} className="input border-0 text-stone-900" aria-label={t("maxRent")} />
              <button className="btn-primary shrink-0 px-6">{t("searchButton")}</button>
            </form>
            <Link href="/match" className="mt-3 inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-medium ring-1 ring-white/25 hover:bg-white/20">
              ✨ {t("aiCta")} →
            </Link>
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              {popular.map((id) => {
                const d = DISTRICTS.find((x) => x.id === id)!;
                return (
                  <Link key={id} href={`/search?district=${id}`} className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15 hover:bg-white/20">
                    {name(d)}
                  </Link>
                );
              })}
            </div>
          </div>

          {preview.length > 0 && (
            <div className="relative hidden h-[420px] md:block" aria-hidden>
              {preview.map((l, i) => {
                const pos = ["left-6 top-0 -rotate-6", "right-0 top-16 rotate-3", "left-16 top-44 -rotate-1"][i];
                const cover = coverUrl(l);
                return (
                  <div key={l.id} className={`absolute w-64 overflow-hidden rounded-2xl bg-white text-stone-900 shadow-2xl shadow-teal-950/40 ${pos}`}>
                    {cover && <img src={cover} alt="" className="h-36 w-full object-cover" />}
                    <div className="p-3">
                      <div className="text-lg font-bold text-teal-800">
                        NT${l.rent.toLocaleString()}
                        <span className="text-xs font-normal text-stone-500">{tl("perMonth")}</span>
                      </div>
                      <div className="truncate text-sm font-medium">{l.title}</div>
                      <div className="mt-1 flex items-center gap-1">
                        {l.flatmates.slice(0, 3).map((f, j) => (
                          <span key={f.id} className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold ring-2 ring-white ${["bg-teal-100 text-teal-800", "bg-orange-100 text-orange-800", "bg-sky-100 text-sky-800"][j]} ${j ? "-ml-2" : ""}`}>
                            {(f.user?.name ?? "?").charAt(0)}
                          </span>
                        ))}
                        <span className="ml-1 text-xs text-stone-500">{districtName(l.district, locale)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative border-t border-white/10 bg-black/10">
          <div className="mx-auto grid max-w-6xl grid-cols-3 divide-x divide-white/10 px-4 py-4 text-center">
            {[
              [String(activeCount), t("statRooms")],
              [String(districtRows.length), t("statDistricts")],
              [t("statFreeValue"), t("statFree")],
            ].map(([v, k]) => (
              <div key={k}>
                <div className="text-xl font-bold md:text-2xl">{v}</div>
                <div className="text-xs text-teal-100/80">{k}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- AI for newcomers ---------- */}
      <section className="mx-auto max-w-6xl px-4 pt-10">
        <Link href="/safety" className="flex flex-col gap-3 rounded-3xl bg-gradient-to-br from-violet-50 via-white to-teal-50 p-6 ring-1 ring-teal-100 transition hover:shadow-md sm:flex-row sm:items-center">
          <span className="text-4xl">🛡️</span>
          <span className="flex-1">
            <span className="block text-lg font-bold">{tai("homeTitle")}</span>
            <span className="block text-sm text-stone-600">{tai("homeText")}</span>
          </span>
          <span className="btn-primary shrink-0">{tai("homeCta")} →</span>
        </Link>
      </section>

      {/* ---------- universities ---------- */}
      <section className="mx-auto max-w-6xl px-4 pt-10">
        <div className="mb-4 flex items-center gap-2">
          <Icon d={icons.cap} className="h-6 w-6 text-teal-700" />
          <h2 className="text-xl font-bold">{t("unisTitle")}</h2>
        </div>
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-6 md:px-0">
          {UNIS.map((u) => (
            <Link key={u.key} href={`/search?station=${u.station}`}
              className="card group min-w-[150px] snap-start p-4 transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md">
              <div className="text-lg font-bold text-teal-800">{t(`unis.${u.key}.short`)}</div>
              <div className="text-xs text-stone-500">{t(`unis.${u.key}.name`)}</div>
              <div className="mt-3 text-xs font-medium text-teal-700 group-hover:underline">{t(`unis.${u.key}.near`)} →</div>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------- latest ---------- */}
      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-xl font-bold">{t("latest")}</h2>
          <Link href="/search" className="text-sm font-medium text-teal-700 hover:underline">{t("seeAll")} →</Link>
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

      {/* ---------- why ---------- */}
      <section className="bg-white py-12">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-2xl font-bold">{t("whyTitle")}</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-stone-600">{t("whyText")}</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {([
              ["people", "bg-teal-50 text-teal-700"],
              ["heart", "bg-orange-50 text-orange-600"],
              ["badge", "bg-sky-50 text-sky-700"],
              ["shield", "bg-emerald-50 text-emerald-700"],
            ] as const).map(([k, color], i) => (
              <div key={k} className="rounded-2xl border border-stone-200 p-5">
                <div className={`mb-3 flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
                  <Icon d={icons[k]} />
                </div>
                <h3 className="font-semibold">{t(`why.${i}.title`)}</h3>
                <p className="mt-1 text-sm text-stone-600">{t(`why.${i}.text`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- how ---------- */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="mb-6 text-2xl font-bold">{t("howTitle")}</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {(["profile", "match", "chat"] as const).map((k, i) => (
            <li key={k} className="relative rounded-2xl bg-gradient-to-br from-stone-50 to-teal-50/60 p-5 ring-1 ring-stone-200">
              <span className="absolute right-4 top-3 text-5xl font-black text-teal-700/10">{i + 1}</span>
              <h3 className="font-semibold">{t(`how.${k}.title`)}</h3>
              <p className="mt-1 text-sm text-stone-600">{t(`how.${k}.text`)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------- offer CTA ---------- */}
      <section className="mx-auto max-w-6xl px-4 pb-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-orange-500 to-amber-500 p-8 text-white md:p-10">
          <div aria-hidden className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/15" />
          <div className="relative flex flex-col items-start gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-bold">{t("offerTitle")}</h2>
              <p className="mt-1 max-w-xl text-orange-50">{t("offerText")}</p>
            </div>
            <Link href="/listings/new" className="shrink-0 rounded-xl bg-white px-5 py-3 font-semibold text-orange-600 shadow-lg hover:bg-orange-50">
              {t("offerCta")} →
            </Link>
          </div>
        </div>
        <p className="mt-6 text-center text-sm text-stone-500">
          <Icon d={icons.shield} className="mr-1 inline h-4 w-4 align-[-2px]" />
          {t("safetyText")}{" "}
          <Link href="/safety" className="text-teal-700 underline">{t("safetyLink")}</Link>
        </p>
      </section>
    </main>
  );
}
