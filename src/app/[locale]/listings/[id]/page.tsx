import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { compatibility } from "@/lib/compat";
import { districtName } from "@/lib/districts";
import { stationById, lineById } from "@/lib/mrt";
import { imageUrl } from "@/lib/uploads";
import { PUBLIC_URL } from "@/lib/config";
import { startConversation } from "@/app/actions/chat";
import { leaveAsFlatmate } from "@/app/actions/listing";
import Avatar from "@/components/Avatar";
import ListingBadges from "@/components/ListingBadges";
import ProfileFacts from "@/components/ProfileFacts";
import ReportButton from "@/components/ReportButton";
import VerifiedBadges from "@/components/VerifiedBadges";
import MapView from "@/components/MapView";
import SafetyTips from "@/components/SafetyTips";
import SafetyBadge from "@/components/SafetyBadge";
import CompatBox from "@/components/CompatBox";
import { blockedEitherWay } from "@/lib/blocks";
import { HouseholdBox, PersonIcon } from "@/components/Household";

async function load(id: string) {
  return db.listing.findUnique({
    where: { id },
    include: {
      photos: { orderBy: { order: "asc" } },
      owner: { include: { profile: true } },
      flatmates: { include: { user: { include: { profile: true } } } },
    },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const l = await load(id);
  if (!l || l.status === "removed" || l.status === "draft") return { robots: { index: false } };
  const noindex = l.demo ? { robots: { index: false } } : {};
  const t = await getTranslations({ locale, namespace: "listing" });
  const title = `${l.title} – NT$${l.rent.toLocaleString()}${t("perMonth")} · ${districtName(l.district, locale)}`;
  const description = l.description.slice(0, 160);
  const images = l.photos[0] ? [`${PUBLIC_URL}${imageUrl(l.photos[0].url)}`] : [`${PUBLIC_URL}/icons/og.png`];
  return {
    title,
    description,
    ...noindex,
    openGraph: { title, description, images, type: "article", url: `${PUBLIC_URL}/${locale}/listings/${l.id}` },
    twitter: { card: "summary_large_image", title, description, images },
    alternates: { canonical: `/${locale}/listings/${l.id}`, languages: { "zh-TW": `/zh-TW/listings/${l.id}`, en: `/en/listings/${l.id}` } },
  };
}

export default async function ListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ joined?: string; limit?: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const l = await load(id);
  const me = await getUser();
  const isOwner = me?.id === l?.ownerId;
  const isAdmin = me?.role === "admin";
  if (!l || l.owner.bannedAt && !isAdmin) notFound();
  if ((l.status === "draft" || l.status === "paused" || l.status === "removed") && !isOwner && !isAdmin) notFound();

  const t = await getTranslations("listing");
  const o = await getTranslations("opt");
  const tHh = await getTranslations("household");
  const tai = await getTranslations("ai");
  const { joined, limit } = await searchParams;
  const station = stationById(l.nearestMrt);
  const blocked = !!me && !isOwner && (await blockedEitherWay(me.id, l.ownerId));
  const myProfile = me ? await db.profile.findUnique({ where: { userId: me.id } }) : null;
  const linked = l.flatmates.filter((f) => f.user);
  const described = l.flatmates.filter((f) => !f.user && (f.description || f.gender || f.age));
  const amFlatmate = !!me && linked.some((f) => f.userId === me.id);
  const compat = me && !isOwner && !amFlatmate ? compatibility(myProfile, linked.map((f) => f.user!.profile)) : null;
  const fmtDate = (d: Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Asia/Taipei" }).format(d);

  const facts: [string, string | null][] = [
    [t("deposit"), l.deposit ? `NT$${l.deposit.toLocaleString()}` : null],
    [t("utilities"), l.utilitiesNote],
    [t("electricity"), l.electricityPerKwh ? t("perKwh", { price: l.electricityPerKwh.toString() }) : null],
    [t("size"), l.sizePing ? t("ping", { n: l.sizePing.toString() }) : null],
    [t("available"), l.availableFrom <= new Date() ? t("availableNow") : fmtDate(l.availableFrom)],
    [t("minStay"), l.minStayMonths ? t("months", { n: l.minStayMonths }) : null],
    [t("furnished"), l.furnished ? t("yes") : t("no")],
  ];

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      {joined && <p className="mb-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{t("joined")}</p>}
      {limit && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("contactLimit")}</p>}
      {l.demo && !l.sourceUrl && <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">ℹ️ {t("demoBanner")}</p>}
      {l.demo && l.sourceUrl && (
        <div className="mb-4 flex flex-col gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
          <p>🧭 {t("sourceBanner", { site: l.sourceSite ?? "PTT" })}</p>
          <div className="flex flex-wrap gap-3 font-medium">
            <a href={l.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">{t("sourceOpen")} ↗</a>
            {l.sourceAlbum && <a href={l.sourceAlbum} target="_blank" rel="noopener noreferrer" className="underline">{t("sourcePhotos")} ↗</a>}
          </div>
        </div>
      )}
      {l.status !== "active" && (
        <p className="mb-4 rounded-xl bg-stone-800 p-3 text-sm text-white">{t(`statusBanner.${l.status}`)}</p>
      )}
      {(isOwner || isAdmin) && (
        <div className="mb-4 flex justify-end">
          <Link href={`/listings/${l.id}/edit`} className="btn text-sm">{t("edit")}</Link>
        </div>
      )}

      {l.photos.length > 0 ? (
        <div className="-mx-4 mb-5 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {l.photos.map((p, i) => (
            <a key={p.id} href={imageUrl(p.url)} target="_blank" className="shrink-0 snap-start">
              <img src={imageUrl(p.url)} alt="" loading={i < 2 ? "eager" : "lazy"}
                className="h-64 w-[85vw] rounded-2xl object-cover sm:h-80 sm:w-[480px]" />
            </a>
          ))}
        </div>
      ) : (
        <div className="mb-5 flex h-48 items-center justify-center rounded-2xl bg-stone-200 text-5xl">🏠</div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          <div>
            <h1 className="text-2xl font-bold">{l.title}</h1>
            <p className="mt-1 text-stone-600">
              {districtName(l.district, locale)}
              {station && (
                <>
                  {" · "}
                  {station.lines.map((li) => (
                    <span key={li} className="mr-0.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: lineById(li)?.color }} />
                  ))}{" "}
                  {t("nearMrt", { station: locale === "en" ? station.en : station.zh })}
                </>
              )}
            </p>
            <p className="mt-2 text-3xl font-bold text-teal-800">
              NT${l.rent.toLocaleString()}
              <span className="text-base font-normal text-stone-500">{t("perMonth")}</span>
            </p>
          </div>

          <section>
            <h2 className="mb-2 font-semibold">{t("conditions")}</h2>
            <ListingBadges l={l} />
            {l.contractType !== "separate" && <p className="hint mt-2">{t(`contractNote.${l.contractType}`)}</p>}
          </section>

          <section className="card p-4">
            <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              {facts.filter((f) => f[1]).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-stone-100 py-2 text-sm">
                  <dt className="text-stone-500">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            {l.sharedSpaces.length > 0 && (
              <div className="mt-3">
                <span className="text-sm text-stone-500">{t("sharedSpaces")}</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {l.sharedSpaces.map((s) => <span key={s} className="chip">{o(`space.${s}`)}</span>)}
                </div>
              </div>
            )}
            {l.languages.length > 0 && (
              <div className="mt-3">
                <span className="text-sm text-stone-500">{t("languages")}</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {l.languages.map((s) => <span key={s} className="chip bg-teal-50 text-teal-800">{o(`lang.${s}`)}</span>)}
                </div>
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-2 font-semibold">{t("description")}</h2>
            <p className="whitespace-pre-line leading-relaxed">{l.description}</p>
          </section>

          <section>
            <h2 className="mb-3 font-semibold">{t("whoLivesHere")}</h2>
            <div className="mb-3"><HouseholdBox l={l} /></div>
            <div className="flex flex-col gap-3">
              {linked.map((f) => (
                <div key={f.id} className="card p-4">
                  <Link href={`/users/${f.user!.id}`} className="mb-3 flex items-center gap-3">
                    <Avatar url={f.user!.avatarUrl} name={f.user!.name} size={44} />
                    <div>
                      <div className="font-medium">
                        {f.user!.name}
                        {f.userId === l.ownerId && <span className="chip ml-2">{t("postedBy")}</span>}
                      </div>
                      <div className="text-xs text-stone-500">
                        {[f.user!.profile?.birthYearRange && o(`age.${f.user!.profile.birthYearRange}`), f.user!.profile?.occupation, f.user!.profile?.school].filter(Boolean).join(" · ")}
                      </div>
                      <VerifiedBadges edu={f.user!.verifiedEduEmail} photo={!!f.user!.verifiedPhotoAt} />
                    </div>
                  </Link>
                  <ProfileFacts p={f.user!.profile} />
                </div>
              ))}
              {described.map((f) => (
                <div key={f.id} className="card flex items-center gap-3 p-4 text-sm">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-100">
                    <PersonIcon gender={(f.gender as "female" | "male" | "diverse" | null) ?? null} size={22} />
                  </span>
                  <span>
                    {f.age && <span className="font-medium">{tHh("age", { n: f.age })} · </span>}
                    {f.description}
                  </span>
                </div>
              ))}
              {!linked.length && !described.length && <p className="text-sm text-stone-500">{t("noFlatmateInfo")}</p>}
              {amFlatmate && (
                <form action={leaveAsFlatmate}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={l.id} />
                  <button className="text-xs text-stone-500 underline">{t("leaveFlatmate")}</button>
                </form>
              )}
            </div>
          </section>

          {l.latApprox && l.lngApprox && (
            <section>
              <h2 className="mb-2 font-semibold">{t("location")}</h2>
              <MapView single height={260} points={[{ id: l.id, lat: l.latApprox, lng: l.lngApprox, label: l.title, href: "" }]} />
              <p className="hint mt-1">🔒 {t("approxLocation")}</p>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
          {!isOwner && !amFlatmate && <CompatBox c={compat} loggedIn={!!me} hasProfile={!!myProfile} listingId={l.id} />}

          <div className="card p-4">
            <Link href={`/users/${l.owner.id}`} className="mb-3 flex items-center gap-3">
              <Avatar url={l.owner.avatarUrl} name={l.owner.name} size={44} />
              <div>
                <div className="text-xs text-stone-500">{t("postedBy")}</div>
                <div className="font-medium">{l.owner.name}</div>
                <VerifiedBadges edu={l.owner.verifiedEduEmail} phone={l.owner.verifiedPhone} line={!!l.owner.lineId} photo={!!l.owner.verifiedPhotoAt} />
              </div>
            </Link>
            {blocked && <p className="rounded-lg bg-stone-100 p-2 text-sm text-stone-600">{t("blockedNotice")}</p>}
            {!isOwner && !blocked && !l.demo && l.status === "active" && (
              <form action={startConversation}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="listingId" value={l.id} />
                <button className="btn-primary w-full py-3">{t("contact")}</button>
              </form>
            )}
            <p className="hint mt-2">{t("posted", { date: fmtDate(l.createdAt) })}</p>
          </div>

          <SafetyBadge listingId={l.id} level={l.demo ? null : l.riskLevel} reasons={l.riskReasons} checkedAt={l.riskCheckedAt} isOwner={isOwner} isAdmin={isAdmin} />
          {!isOwner && l.status === "active" && (
            <Link href={`/ai/agent?listing=${l.id}`} className="card flex items-center gap-3 p-4 hover:bg-stone-50">
              <span className="text-2xl">🤖</span>
              <span className="text-sm">
                <span className="block font-semibold">{tai(l.demo ? "askAgentDemo" : "askAgent")}</span>
                <span className="text-stone-600">{tai("askAgentText")}</span>
              </span>
            </Link>
          )}
          <SafetyTips compact />
          {!isOwner && !l.demo && <div className="text-center"><ReportButton type="listing" id={l.id} /></div>}
        </aside>
      </div>
    </main>
  );
}
