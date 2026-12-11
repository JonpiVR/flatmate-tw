import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { DISTRICTS, districtName } from "@/lib/districts";
import { stationName } from "@/lib/mrt";
import { coverUrl, listingCardInclude } from "@/lib/listings";
import { MAX_CANDIDATES, profileComplete, recommend, type RecFilters } from "@/lib/recommend";
import { AI_ENABLED } from "@/lib/ai";
import MatchForm from "@/components/MatchForm";
import CopyText from "@/components/CopyText";
import { HouseholdLine } from "@/components/Household";
import type { Profile, User } from "@prisma/client";
import ProfileFacts from "@/components/ProfileFacts";
import { listingCompat } from "@/lib/listings";

const PROFILE_FIELDS = ["sleepSchedule", "cleanliness", "cooking", "guests", "noise", "wfh", "smoking", "pets", "languages", "birthYearRange"] as const;
function missingFields(p: Profile) {
  return PROFILE_FIELDS.filter((k) => {
    const v = p[k];
    return v === null || v === undefined || (Array.isArray(v) && v.length === 0);
  });
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: "match" }))("title"), robots: { index: false } };
}

type SP = { d?: string; max?: string; min?: string; from?: string; w?: string };

function parse(sp: SP): RecFilters | null {
  const max = parseInt(sp.max ?? "", 10);
  if (!Number.isFinite(max) || max < 1000) return null;
  const min = parseInt(sp.min ?? "", 10);
  const districts = (sp.d ?? "").split(",").filter((id) => DISTRICTS.some((d) => d.id === id)).slice(0, 3);
  return {
    districts,
    max: Math.min(max, 200000),
    min: Number.isFinite(min) && min > 0 && min < max ? min : undefined,
    from: sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : undefined,
    wishes: sp.w?.slice(0, 300) || undefined,
  };
}

export default async function MatchPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<SP> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const t = await getTranslations("match");
  const sp = await searchParams;
  const profile = await db.profile.findUnique({ where: { userId: user.id } });
  const filters = parse(sp);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6">
        <span className="chip bg-teal-50 font-medium text-teal-800">✨ AI</span>
        <h1 className="mt-2 text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-stone-600">{t("intro", { n: MAX_CANDIDATES })}</p>
      </div>

      {!profileComplete(profile) ? (
        <div className="card bg-teal-50 p-5">
          <p className="mb-3 text-teal-900">{t("needProfile")}</p>
          <Link href="/profile?next=/match" className="btn-primary">{t("completeProfile")}</Link>
        </div>
      ) : (
        <>
          <ProfileBasis profile={profile!} />
          <MatchForm
            locale={locale}
            initial={{
              districts: filters?.districts ?? [],
              max: filters?.max,
              min: filters?.min,
              from: filters?.from,
              wishes: filters?.wishes ?? profile?.lookingFor ?? undefined,
            }}
          />
          {!AI_ENABLED && <p className="mt-4 text-sm text-amber-700">{t("aiOff")}</p>}
          {/* the form jumps here (#ai-results), so on a phone the spinner and the results are on screen right away */}
          <div id="ai-results" className="scroll-mt-20">
            {filters && (
              <Suspense key={JSON.stringify(filters)} fallback={<Thinking />}>
                <Results user={user} profile={profile!} filters={filters} locale={locale} />
              </Suspense>
            )}
          </div>
        </>
      )}
    </main>
  );
}

async function ProfileBasis({ profile }: { profile: Profile }) {
  const t = await getTranslations("match");
  const tp = await getTranslations("profile");
  const missing = missingFields(profile);
  return (
    <div className="card mb-4 p-5">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{t("basisTitle")}</h2>
        <Link href="/profile?next=/match" className="text-sm text-teal-700 underline">{t("editProfile")}</Link>
      </div>
      <p className="hint mb-3">{t("basisText")}</p>
      <ProfileFacts p={profile} />
      {missing.length > 0 && (
        <p className="mt-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
          {t("missing", { fields: missing.map((k) => tp(k === "birthYearRange" ? "age" : k)).join(", ") })}
        </p>
      )}
    </div>
  );
}

async function Thinking() {
  const t = await getTranslations("match");
  return (
    <div className="mt-6 flex items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-5 text-teal-900">
      <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-teal-700 border-t-transparent" />
      <span>{t("thinkingLong")}</span>
    </div>
  );
}

async function Results({ user, profile, filters, locale }: { user: User; profile: Profile; filters: RecFilters; locale: string }) {
  const t = await getTranslations("match");
  const tl = await getTranslations("listing");
  const tp = await getTranslations("profile");
  // remember the wishes for next time
  let prof = profile;
  if ((filters.wishes ?? null) !== (profile.lookingFor ?? null)) {
    prof = await db.profile.update({ where: { userId: user.id }, data: { lookingFor: filters.wishes ?? null } });
  }
  const r = await recommend(user, prof, filters, locale);
  const searchHref = `/search?${new URLSearchParams({
    ...(filters.districts.length === 1 ? { district: filters.districts[0] } : {}),
    max: String(filters.max),
    ...(filters.min ? { min: String(filters.min) } : {}),
    ...(filters.from ? { from: filters.from } : {}),
  })}`;

  if (r.status === "none") {
    return (
      <div className="card mt-6 p-6 text-center">
        <p className="mb-2 font-medium">{t("none")}</p>
        <p className="text-sm text-stone-600">{t("noneHint")}</p>
      </div>
    );
  }

  const listings = await db.listing.findMany({ where: { id: { in: r.picks.map((p) => p.id) } }, include: listingCardInclude });
  const byId = new Map(listings.map((l) => [l.id, l]));

  return (
    <section className="mt-8">
      <p className="text-sm text-stone-500">
        {t("compared", { compared: r.compared, total: r.total })}
        {r.total > r.compared && <> · {t("narrowHint")}</>}
      </p>
      {r.status === "fallback" && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("fallback")}</p>}
      {r.status === "limit" && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("limit")}</p>}
      {r.summary && <p className="mt-3 rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 p-4 text-teal-950 ring-1 ring-teal-100">✨ {r.summary}</p>}

      <ol className="mt-4 flex flex-col gap-4">
        {r.picks.map((p, i) => {
          const l = byId.get(p.id);
          if (!l) return null;
          const cover = coverUrl(l);
          const station = stationName(l.nearestMrt, locale);
          const cmp = listingCompat(l, { id: user.id, profile: prof });
          return (
            <li key={p.id} className="card overflow-hidden">
              <Link href={`/listings/${l.id}`} className="flex gap-3 p-3 hover:bg-stone-50">
                <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-xl bg-stone-200">
                  {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
                  <span className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">{i + 1}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-teal-800">NT${l.rent.toLocaleString()}<span className="text-xs font-normal text-stone-500">{tl("perMonth")}</span></span>
                    {p.score !== null && <span className="chip bg-teal-700 font-semibold text-white">{p.score}%</span>}
                  </div>
                  <div className="truncate font-medium">{l.title}</div>
                  <div className="truncate text-xs text-stone-500">{districtName(l.district, locale)}{station && ` · ${tl("nearMrt", { station })}`}</div>
                  <div className="mt-1"><HouseholdLine l={l} /></div>
                </div>
              </Link>
              {cmp && cmp.details.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-stone-100 px-4 py-2 text-xs">
                  <span className="text-stone-500">{t("profileMatch")}:</span>
                  {cmp.details
                    .slice()
                    .sort((a, b) => b.match - a.match)
                    .map((d) => (
                      <span key={d.attr} className={`chip ${d.match >= 0.75 ? "bg-emerald-50 text-emerald-800" : d.match >= 0.5 ? "bg-stone-100 text-stone-700" : "bg-amber-50 text-amber-800"}`}>
                        {d.match >= 0.75 ? "✓" : d.match >= 0.5 ? "≈" : "⚠"} {tp(d.attr)}
                      </span>
                    ))}
                </div>
              )}
              {(p.why.length > 0 || p.discuss || p.firstMessage) && (
                <div className="border-t border-stone-100 bg-stone-50/60 p-4 text-sm">
                  {p.headline && p.headline !== l.title && <p className="mb-2 font-semibold text-teal-900">{p.headline}</p>}
                  {p.why.length > 0 && (
                    <ul className="mb-2 flex flex-col gap-1">
                      {p.why.map((w, j) => <li key={j} className="flex gap-2"><span className="text-teal-600">✓</span><span>{w}</span></li>)}
                    </ul>
                  )}
                  {p.discuss && <p className="mb-2 flex gap-2 text-stone-700"><span>💬</span><span><span className="font-medium">{t("discuss")}:</span> {p.discuss}</span></p>}
                  {p.firstMessage && (
                    <div className="rounded-xl bg-white p-3 ring-1 ring-stone-200">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-xs font-medium text-stone-500">{t("firstMessage")}</span>
                        <CopyText text={p.firstMessage} />
                      </div>
                      <p className="text-stone-800">{p.firstMessage}</p>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {r.tip && <p className="mt-4 text-sm text-stone-600">💡 {r.tip}</p>}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link href={searchHref} className="text-teal-700 underline">{t("seeAll", { n: r.total })}</Link>
        <span className="text-xs text-stone-400">{t("disclaimer")}</span>
      </div>
    </section>
  );
}
