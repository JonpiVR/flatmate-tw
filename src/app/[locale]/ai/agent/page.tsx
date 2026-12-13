import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { AI_ENABLED } from "@/lib/ai";
import { coverUrl, listingCardInclude, listingCompat } from "@/lib/listings";
import { districtName } from "@/lib/districts";
import { profileComplete } from "@/lib/recommend";
import AgentRunner from "@/components/ai/AgentRunner";
import { HouseholdLine } from "@/components/Household";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "ai.agent" }))("title"), robots: { index: false } };
}

export default async function AgentPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ listing?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const t = await getTranslations("ai.agent");
  const ta = await getTranslations("ai");
  const { listing: listingId } = await searchParams;
  const profile = await db.profile.findUnique({ where: { userId: user.id } });
  const l = listingId ? await db.listing.findUnique({ where: { id: listingId }, include: listingCardInclude }) : null;

  // no room chosen yet: offer the best matching rooms by compatibility score
  const choices = l
    ? []
    : (await db.listing.findMany({ where: { status: "active", ownerId: { not: user.id } }, include: listingCardInclude, take: 200, orderBy: { createdAt: "desc" } }))
        .map((x) => ({ x, c: listingCompat(x, { id: user.id, profile }) }))
        .filter((r) => !r.c?.conflicts.length)
        .sort((a, b) => (b.c?.score ?? -1) - (a.c?.score ?? -1))
        .slice(0, 6);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Link href={l ? `/listings/${l.id}` : "/match"} className="text-sm text-teal-700 underline">← {l ? t("backToListing") : t("backToPicks")}</Link>
      <div className="mb-6 mt-3">
        <span className="chip bg-violet-50 font-medium text-violet-800">🤖 AI agent</span>
        <h1 className="mt-2 text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-stone-600">{t("intro")}</p>
      </div>
      {!AI_ENABLED && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{ta("aiOff")}</p>}
      {!profileComplete(profile) && (
        <p className="mb-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">
          {t("needProfile")} <Link href="/profile?next=/ai/agent" className="underline">{t("completeProfile")}</Link>
        </p>
      )}

      {l && l.status === "active" ? (
        <>
          <div className="card mb-5 flex gap-3 p-3">
            <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-stone-200">
              {coverUrl(l) && <img src={coverUrl(l)!} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-teal-800">NT${l.rent.toLocaleString()}</div>
              <Link href={`/listings/${l.id}`} className="block truncate font-medium hover:underline">{l.title}</Link>
              <div className="text-xs text-stone-500">{districtName(l.district, locale)}</div>
              <div className="mt-1"><HouseholdLine l={l} /></div>
            </div>
          </div>
          {!l.demo && !user.verifiedPhotoAt ? (
            <div className="card flex flex-col items-start gap-3 p-5">
              <p>📷 {t("needVerify")}</p>
              <Link href={`/verify?next=${encodeURIComponent(`/ai/agent?listing=${l.id}`)}`} className="btn-primary">{t("verifyNow")}</Link>
            </div>
          ) : (
            <AgentRunner key={l.id} locale={locale} listing={{ id: l.id, title: l.title, rent: l.rent }} />
          )}
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <h2 className="font-semibold">{t("choose")}</h2>
          {choices.map(({ x, c }) => (
            <Link key={x.id} href={`/ai/agent?listing=${x.id}`} className="card flex gap-3 p-3 hover:bg-stone-50">
              <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-stone-200">
                {coverUrl(x) && <img src={coverUrl(x)!} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-teal-800">NT${x.rent.toLocaleString()}</span>
                  {c?.score != null && <span className="chip bg-teal-700 font-semibold text-white">{c.score}%</span>}
                </div>
                <div className="truncate font-medium">{x.title}</div>
                <div className="text-xs text-stone-500">{districtName(x.district, locale)}</div>
              </div>
            </Link>
          ))}
          {!choices.length && <p className="text-sm text-stone-500">{t("noRooms")}</p>}
        </div>
      )}
    </main>
  );
}
