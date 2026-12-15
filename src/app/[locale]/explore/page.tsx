import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { areaName, cityName, kindName, placeName } from "@/lib/zh-terms";
import { MAX_POSTS, normArea, REUSE_HOURS } from "@/lib/explore";
import { searchArea } from "@/app/actions/explore";
import { SearchButton } from "@/components/explore/SearchButton";
import { AgentProgress } from "@/components/explore/AgentProgress";
import { WholeFlatCard, UsersIcon, perPerson, type OpenLobby } from "@/components/explore/WholeFlatCard";

// Rooms the explorer agents found. Searching an area sends the agents out (queued, scripts/explorer/worker.mjs)
// unless that area was searched in the last REUSE_HOURS – then the saved rooms are the answer and PTT is not asked again.
// This page never fetches anything itself. Never select `contact` or anything address-like: this page is public.

const QUICK = ["台北", "新北", "桃園", "林口", "龜山", "中壢", "新竹", "台中", "台南", "高雄"];
const AGENTS = [
  { key: "navigator", icon: "🧭" },
  { key: "fetcher", icon: "📄" },
  { key: "checker", icon: "✅" },
  { key: "translator", icon: "🌐" },
  { key: "photos", icon: "🖼️" },
];

type F = { max?: string; q?: string; flagged?: string; type?: string; beds?: string };
// Room type filter: the judge step's offerType (scripts/explorer/judge.mjs).
const TYPES = [
  { key: "any", offer: null },
  { key: "shared", offer: "shared_room" },
  { key: "own", offer: "room" },
  { key: "whole", offer: "whole_flat" },
] as const;
const BEDS = [2, 3, 4];
const ASKABLE = ["flatmates", "sleepSchedule", "cleanliness", "guests", "noise", "petsAllowed", "smokingAllowed", "depositMonths", "cookingAllowed"];

// Lobbies still taking people, per whole flat (phase 2 fills this in).
async function openLobbies(_ids: string[]): Promise<Map<string, NonNullable<OpenLobby>>> {
  return new Map();
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "explore" });
  return { title: t("metaTitle") };
}

export default async function Explore({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<F> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const f = await searchParams;
  const t = await getTranslations("explore");
  const max = parseInt(f.max ?? "", 10);
  const q = normArea(f.q) ?? f.q?.trim().replace(/區$/, "");
  const area = normArea(f.q);
  const type = TYPES.find((x) => x.key === f.type) ?? TYPES[0];
  const whole = type.key === "whole";
  const beds = whole ? (BEDS.find((b) => b === parseInt(f.beds ?? "", 10)) ?? 2) : null;

  const where: Prisma.ExternalListingWhereInput = {
    gone: false,
    ...(f.flagged ? {} : { checkStatus: { in: ["pass", "pass_on_retry"] } }),
    // whole flats: max is per person, checked below once seats are known
    ...(Number.isFinite(max) && !whole ? { rentMin: { lte: max } } : {}),
    ...(type.offer ? { offerType: type.offer } : {}),
    ...(beds ? { bedrooms: { gte: beds } } : {}),
    ...(q ? { OR: [{ districtRaw: { contains: q } }, { city: { contains: q } }, { title: { contains: q } }] } : {}),
  };
  const since = new Date(Date.now() - REUSE_HOURS * 3600e3);
  const [found, last, job] = await Promise.all([
    db.externalListing.findMany({
      where,
      orderBy: [{ rentMin: "asc" }],
      take: whole ? 200 : 60,
      select: {
        id: true, title: true, titleEn: true, city: true, districtRaw: true, rentMin: true, rentMax: true, depositMonths: true, sizePing: true,
        kind: true, petsAllowed: true, cookingAllowed: true, smokingAllowed: true, unknown: true, photos: true,
        checkStatus: true, checkWarnings: true, sourceUrl: true, summaryEn: true,
        offerType: true, offerQuote: true, roomSeats: true, seatsTotal: true, bedrooms: true, livingRooms: true, bathrooms: true, genderRule: true,
      },
    }),
    db.externalListing.findFirst({ orderBy: { fetchedAt: "desc" }, select: { fetchedAt: true } }),
    area ? db.searchJob.findFirst({ where: { area, createdAt: { gte: since } }, orderBy: { createdAt: "desc" } }) : null,
  ]);
  const ago = (d: Date) => {
    const h = Math.floor((Date.now() - d.getTime()) / 3600e3);
    return h < 1 ? t("justNow") : t("hoursAgo", { n: h });
  };
  const rooms = whole
    ? found
        .filter((r) => !Number.isFinite(max) || (perPerson(r) ?? Infinity) <= max)
        .sort((a, b) => (perPerson(a) ?? Infinity) - (perPerson(b) ?? Infinity))
        .slice(0, 60)
    : found;
  const lobbies = await openLobbies(rooms.filter((r) => r.offerType === "whole_flat").map((r) => r.id));
  const live = job && (job.status === "queued" || job.status === "running");
  const nFilters = (type.key !== "any" ? 1 : 0) + (Number.isFinite(max) ? 1 : 0) + (beds && beds !== 2 ? 1 : 0) + (f.flagged ? 1 : 0);
  const typeLabel = (k: string) => t(`t_${k}`);
  const fmt = (d: Date) => d.toLocaleString(locale === "en" ? "en-GB" : "zh-TW", { dateStyle: "medium", timeStyle: "short" });

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="mt-1 max-w-2xl text-sm text-stone-600">{t("intro")}</p>
      <p className="mt-2 text-xs text-stone-500">{last ? t("lastRun", { date: fmt(last.fetchedAt) }) : t("never")}</p>

      <form action={searchArea} className="card mt-4 flex flex-col gap-3 p-2 md:gap-4 md:p-4">
        <input type="hidden" name="locale" value={locale} />
        <div className="flex items-end gap-2 md:gap-3">
          <label className="label min-w-0 flex-1">
            <span className="sr-only md:not-sr-only">{t("area")}</span>
            <input name="q" defaultValue={f.q} placeholder="林口" className="input border-0 text-lg md:border" />
          </label>
          <SearchButton label={t("search")} busy={t("sending")} />
        </div>
        {/* phone: filters fold away behind "Filters · n"; desktop: always shown (concept art) */}
        <input type="checkbox" id="explore-filters" className="peer sr-only" />
        <div className="-mx-2 flex gap-2 overflow-x-auto px-2 pb-1 md:hidden">
          <label htmlFor="explore-filters" className="flex min-h-9 flex-none cursor-pointer items-center gap-1.5 rounded-full border border-stone-900 bg-stone-900 px-3 text-sm font-medium text-white">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            {t("filters", { n: nFilters })}
          </label>
          {type.key !== "any" && <span className="flex min-h-9 flex-none items-center gap-1.5 rounded-full border border-teal-700 bg-teal-50 px-3 text-sm font-medium text-teal-800">✓ {typeLabel(type.key)}</span>}
          {Number.isFinite(max) && <span className="flex min-h-9 flex-none items-center gap-1.5 rounded-full border border-teal-700 bg-teal-50 px-3 text-sm font-medium text-teal-800">✓ {whole ? t("maxEachChip", { n: max.toLocaleString() }) : t("maxChip", { n: max.toLocaleString() })}</span>}
        </div>
        <div className="hidden flex-col gap-3 px-2 pb-2 peer-checked:flex md:flex md:flex-row md:flex-wrap md:items-center md:gap-3 md:p-0">
          <span className="text-sm font-medium">{t("roomType")}</span>
          <div role="radiogroup" className="group/type inline-flex flex-wrap overflow-hidden rounded-xl border border-stone-300 bg-white">
            {TYPES.map((x, i) => (
              <label key={x.key} className={`relative flex min-h-11 cursor-pointer items-center px-3.5 text-sm text-stone-700 has-[:checked]:bg-teal-700 has-[:checked]:font-semibold has-[:checked]:text-white ${i ? "border-l border-stone-300" : ""}`}>
                <input type="radio" name="type" value={x.key} defaultChecked={x.key === type.key} className="sr-only" />
                {typeLabel(x.key)}
              </label>
            ))}
          </div>
          {/* bedrooms only mean something for whole flats: shown when 整層 is picked (no script needed) */}
          <label className="hidden items-center gap-2 text-sm font-medium [form:has(input[value=whole]:checked)_&]:flex">
            {t("bedrooms")}
            <select name="beds" defaultValue={String(beds ?? 2)} className="input w-auto py-2.5">
              {BEDS.map((b) => <option key={b} value={b}>{b}+</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm font-medium">
            <span className="[form:has(input[value=whole]:checked)_&]:hidden">{t("maxRent")}</span>
            <span className="hidden [form:has(input[value=whole]:checked)_&]:inline">{t("maxRentEach")}</span>
            <input name="max" inputMode="numeric" defaultValue={f.max} placeholder={whole ? "9000" : "15000"} className="input w-28" />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="flagged" value="1" defaultChecked={!!f.flagged} className="h-4 w-4 accent-teal-700" /> {t("showFlagged")}
          </label>
          <div className="flex w-full flex-wrap gap-2">
            {QUICK.map((a) => (
              <a key={a} href={`/${locale}/explore?q=${encodeURIComponent(a)}`} className="chip bg-stone-100 text-stone-700 hover:bg-teal-50 hover:text-teal-800">
                📍 {placeName(a, locale) || a}
              </a>
            ))}
          </div>
        </div>
      </form>

      {whole && (
        <div className="card mt-4 flex items-start gap-3 border-teal-200 bg-teal-50 p-3 md:p-4">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-white text-teal-700"><UsersIcon size={22} /></span>
          <p className="text-sm text-teal-900"><strong>{t("wholeBannerTitle")}</strong> {t("wholeBanner")}</p>
        </div>
      )}

      {job && live && (
        <AgentProgress
          status={job.status}
          step={job.step}
          read={job.read}
          saved={job.saved}
          max={MAX_POSTS}
          title={t("agentsOut", { area: placeName(job.area, locale) || job.area })}
          waiting={t("queued")}
          readLabel={t("readN")}
          savedLabel={t("savedN")}
          agents={AGENTS.map((a) => ({ ...a, name: t(`a_${a.key}`), does: t(`a_${a.key}_does`) }))}
        />
      )}
      {job && job.status === "done" && (
        <p className="card mt-4 flex items-center gap-3 p-4 text-sm text-stone-700">
          <span className="text-2xl">🗂️</span>
          <span>{t("searchedBefore", { area: placeName(job.area, locale) || job.area, ago: ago(job.finishedAt ?? job.createdAt), read: job.read, saved: job.saved, hours: REUSE_HOURS })}</span>
        </p>
      )}
      {job && job.status === "failed" && <p className="card mt-4 p-4 text-sm text-red-700">⚠️ {t("failed")}</p>}
      {area && !job && (
        <form action={searchArea} className="card mt-4 flex flex-wrap items-center gap-3 p-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="q" value={area} />
          <span className="text-2xl">🧭</span>
          <span className="flex-1 text-sm text-stone-700">{t("notSearched", { area: placeName(area, locale) || area })}</span>
          <SearchButton label={t("sendAgents")} busy={t("sending")} />
        </form>
      )}

      <p className="mt-4 text-sm text-stone-500">
        {whole
          ? [t("wholeCount", { n: rooms.length }), t("bedsMin", { n: beds ?? 2 }), Number.isFinite(max) && t("upToEach", { n: max.toLocaleString() })].filter(Boolean).join(" · ")
          : t("count", { n: rooms.length })}
      </p>
      {rooms.length === 0 && !live && <p className="card mt-3 p-6 text-center text-stone-600">{t("empty")}</p>}

      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rooms.map((r) => {
          if (r.offerType === "whole_flat" && (r.seatsTotal ?? r.bedrooms ?? 0) >= 2) {
            return <WholeFlatCard key={r.id} f={r} locale={locale} lobby={lobbies.get(r.id) ?? null} />;
          }
          const pics = (r.photos as { src?: string; link?: string; site?: string }[] | null) ?? [];
          const photo = pics.find((p) => p.src)?.src;
          const album = pics.find((p) => p.link);
          const asks = r.unknown.filter((u) => ASKABLE.includes(u));
          const facts = [
            r.depositMonths != null && t("deposit", { n: r.depositMonths }),
            r.sizePing != null && t("size", { n: Number(r.sizePing) }),
            r.petsAllowed === false && t("f_pets_no"),
            r.petsAllowed === true && t("f_pets_yes"),
            r.cookingAllowed === false && t("f_cook_no"),
            r.cookingAllowed === true && t("f_cook_yes"),
            r.smokingAllowed === false && t("f_smoke_no"),
          ].filter(Boolean) as string[];
          const ok = r.checkStatus !== "flagged";
          return (
            <article key={r.id} className="card overflow-hidden">
              <div className="relative aspect-[4/3] bg-stone-200">
                {photo ? (
                  <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : album ? (
                  <a href={album.link} target="_blank" rel="noopener noreferrer" className="flex h-full flex-col items-center justify-center gap-2 bg-stone-100 text-stone-600 hover:bg-stone-200">
                    <span className="text-4xl">🖼️</span>
                    <span className="rounded-full bg-white px-3 py-1 text-sm font-medium text-teal-800 shadow-sm">
                      {t("seePhotos", { site: album.site ?? "" })} ↗
                    </span>
                  </a>
                ) : (
                  <div className="flex h-full items-center justify-center text-4xl text-stone-400">🏠</div>
                )}
                <span className={`chip absolute left-2 top-2 font-medium ${ok ? "bg-teal-700 text-white" : "bg-red-600 text-white"}`}>
                  {ok ? `✓ ${t("checked")}` : `! ${t("flagged")}`}
                </span>
                <span className="chip absolute bottom-2 right-2 bg-white/90 text-stone-700 shadow-sm">{t("source")}</span>
              </div>
              <div className="flex flex-col gap-2 p-3">
                <div className="text-lg font-bold text-teal-800">
                  {r.rentMin != null ? `NT$${r.rentMin.toLocaleString()}${r.rentMax && r.rentMax !== r.rentMin ? `–${r.rentMax.toLocaleString()}` : ""}` : "NT$ ?"}
                  <span className="text-xs font-normal text-stone-500">{t("perMonth")}</span>
                </div>
                {locale === "en" && r.titleEn ? (
                  <h3 className="line-clamp-2 font-medium">{r.titleEn}</h3>
                ) : (
                  <h3 className="line-clamp-2 font-medium" lang="zh-TW">{r.title}</h3>
                )}
                {locale === "en" && !r.titleEn && <p className="-mt-1 text-xs text-stone-500">{t("originalTitle")}</p>}
                {locale === "en" && r.summaryEn && <p className="line-clamp-4 text-sm text-stone-700">{r.summaryEn}</p>}
                <p className="text-sm text-stone-600">
                  {[cityName(r.city, locale), areaName(r.districtRaw, locale), kindName(r.kind, locale)].filter(Boolean).join(" · ")}
                </p>
                {facts.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {facts.map((x) => <span key={x} className="chip bg-teal-50 text-teal-800">{x}</span>)}
                  </div>
                )}
                {asks.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {asks.slice(0, 4).map((u) => <span key={u} className="chip bg-amber-50 text-amber-900">{t(`u_${u}`)}</span>)}
                    {asks.length > 4 && <span className="chip">{t("unknownMore", { n: asks.length - 4 })}</span>}
                  </div>
                )}
                {r.checkWarnings.length > 0 && <p className="text-xs text-red-700">{t("warning")}: {r.checkWarnings.join(", ")}</p>}
                <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-teal-700 hover:text-teal-800">
                  {t("open")} ↗
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
