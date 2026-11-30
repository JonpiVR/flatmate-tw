import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { listingCompat, searchListings, type SearchFilters } from "@/lib/listings";
import { DISTRICTS } from "@/lib/districts";
import { MRT_LINES, MRT_STATIONS } from "@/lib/mrt";
import { LANGUAGES } from "@/lib/options";
import ListingCard from "@/components/ListingCard";
import { hiddenUserIds } from "@/lib/blocks";
import MapView from "@/components/MapView";

const PAGE = 24;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "search" });
  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default async function Search({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<SearchFilters>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const f = await searchParams;
  const t = await getTranslations("search");
  const o = await getTranslations("opt");
  const tb = await getTranslations("badge");
  const me = await getUser();
  const seeker = me ? { id: me.id, profile: await db.profile.findUnique({ where: { userId: me.id } }) } : null;

  const lineStations = f.line ? MRT_STATIONS.filter((s) => s.lines.includes(f.line!)).map((s) => s.id) : null;
  const rows = await searchListings(f, lineStations, await hiddenUserIds(me?.id));
  let results = rows.map((l) => ({ l, c: listingCompat(l, seeker) }));
  if (f.nc) results = results.filter((r) => !r.c?.conflicts.length);
  if (f.sort === "match") results.sort((a, b) => (b.c?.score ?? -1) - (a.c?.score ?? -1));

  const page = Math.max(1, parseInt(f.page ?? "1", 10) || 1);
  const pages = Math.max(1, Math.ceil(results.length / PAGE));
  const shown = results.slice((page - 1) * PAGE, page * PAGE);
  const name = (d: { zh: string; en: string }) => (locale === "en" ? d.en : d.zh);
  const qs = (patch: Partial<SearchFilters>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...patch })) if (v) p.set(k, String(v));
    const s = p.toString();
    return s ? `/search?${s}` : "/search";
  };
  const filterKeys: (keyof SearchFilters)[] = ["min", "max", "district", "line", "station", "from", "gender", "lang", "reg", "tax", "subsidy", "separate", "furnished", "nc", "q"];
  const activeCount = filterKeys.filter((k) => f[k]).length;
  const check = (k: keyof SearchFilters, label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={k} value="1" defaultChecked={!!f[k]} className="h-4 w-4 accent-teal-700" /> {label}
    </label>
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-4 text-2xl font-bold">{t("title")}</h1>
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <details className="card group self-start p-4 lg:sticky lg:top-20">
          <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
            <span>
              {t("filters")} {activeCount > 0 && <span className="chip ml-1 bg-teal-700 text-white">{activeCount}</span>}
            </span>
            <span className="text-stone-400 group-open:rotate-180">▾</span>
          </summary>
          <form method="get" className="mt-4 flex flex-col gap-4">
            {f.view && <input type="hidden" name="view" value={f.view} />}
            <input name="q" defaultValue={f.q} placeholder={t("keyword")} className="input" />
            <div>
              <span className="text-sm font-medium">{t("price")}</span>
              <div className="mt-1 flex items-center gap-2">
                <input name="min" inputMode="numeric" defaultValue={f.min} placeholder={t("min")} className="input" />
                <span>–</span>
                <input name="max" inputMode="numeric" defaultValue={f.max} placeholder={t("max")} className="input" />
              </div>
            </div>
            <label className="label">
              {t("district")}
              <select name="district" defaultValue={f.district ?? ""} className="input">
                <option value="">{t("any")}</option>
                {DISTRICTS.map((d) => (
                  <option key={d.id} value={d.id}>{name(d)}</option>
                ))}
              </select>
            </label>
            <label className="label">
              {t("line")}
              <select name="line" defaultValue={f.line ?? ""} className="input">
                <option value="">{t("any")}</option>
                {MRT_LINES.map((l) => (
                  <option key={l.id} value={l.id}>{name(l)}</option>
                ))}
              </select>
            </label>
            <label className="label">
              {t("station")}
              <select name="station" defaultValue={f.station ?? ""} className="input">
                <option value="">{t("any")}</option>
                {MRT_STATIONS.filter((s) => !f.line || s.lines.includes(f.line)).map((s) => (
                  <option key={s.id} value={s.id}>{name(s)}</option>
                ))}
              </select>
            </label>
            <label className="label">
              {t("moveInBy")}
              <input type="date" name="from" defaultValue={f.from} className="input" />
            </label>
            <label className="label">
              {t("gender")}
              <select name="gender" defaultValue={f.gender ?? ""} className="input">
                <option value="">{t("any")}</option>
                <option value="female">{t("genderFemale")}</option>
                <option value="male">{t("genderMale")}</option>
              </select>
            </label>
            <label className="label">
              {t("language")}
              <select name="lang" defaultValue={f.lang ?? ""} className="input">
                <option value="">{t("any")}</option>
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{o(`lang.${l}`)}</option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t("conditions")}</span>
              {check("reg", tb("register"))}
              {check("tax", tb("tax"))}
              {check("subsidy", tb("subsidy"))}
              {check("separate", tb("contract.separate"))}
              {check("furnished", t("furnished"))}
              {me && check("nc", t("hideConflicts"))}
            </div>
            <label className="label">
              {t("sort")}
              <select name="sort" defaultValue={f.sort ?? "new"} className="input">
                <option value="new">{t("sortNew")}</option>
                <option value="price_asc">{t("sortPriceAsc")}</option>
                <option value="price_desc">{t("sortPriceDesc")}</option>
                {me && <option value="match">{t("sortMatch")}</option>}
              </select>
            </label>
            <button className="btn-primary">{t("apply")}</button>
            {activeCount > 0 && (
              <Link href="/search" className="text-center text-sm text-stone-500 underline">{t("reset")}</Link>
            )}
          </form>
        </details>

        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-stone-600">{t("count", { n: results.length })}</p>
            <div className="flex rounded-xl border border-stone-300 bg-white p-0.5 text-sm">
              <Link href={qs({ view: undefined, page: undefined })} className={`rounded-lg px-3 py-1 ${f.view !== "map" ? "bg-teal-700 text-white" : ""}`}>
                {t("list")}
              </Link>
              <Link href={qs({ view: "map", page: undefined })} className={`rounded-lg px-3 py-1 ${f.view === "map" ? "bg-teal-700 text-white" : ""}`}>
                {t("map")}
              </Link>
            </div>
          </div>
          <Link
            href={`/match?${new URLSearchParams({ ...(f.district ? { d: f.district } : {}), ...(f.max ? { max: f.max } : {}), ...(f.min ? { min: f.min } : {}), ...(f.from ? { from: f.from } : {}) })}`}
            className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-teal-700 to-emerald-700 p-3 text-sm text-white hover:brightness-110"
          >
            <span>✨ {t("aiBanner")}</span>
            <span className="shrink-0 font-semibold">{t("aiLink")} →</span>
          </Link>
          {me && !seeker?.profile && (
            <p className="mb-3 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">
              {t("profileHint")}{" "}
              <Link href="/profile?next=/search" className="underline">{t("profileLink")}</Link>
            </p>
          )}
          {f.view === "map" ? (
            <MapView
              height={560}
              points={results
                .filter((r) => r.l.latApprox && r.l.lngApprox)
                .map((r) => ({
                  id: r.l.id,
                  lat: r.l.latApprox!,
                  lng: r.l.lngApprox!,
                  label: `NT$${r.l.rent.toLocaleString()} · ${r.l.title}`,
                  href: `/${locale}/listings/${r.l.id}`,
                }))}
            />
          ) : results.length === 0 ? (
            <div className="card p-8 text-center text-stone-600">
              <p className="mb-3">{t("none")}</p>
              <Link href="/listings/new" className="text-teal-700 underline">{t("noneCta")}</Link>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {shown.map(({ l, c }) => (
                  <ListingCard key={l.id} l={l} compat={c} locale={locale} />
                ))}
              </div>
              {pages > 1 && (
                <div className="mt-6 flex justify-center gap-2">
                  {page > 1 && <Link href={qs({ page: String(page - 1) })} className="btn text-sm">‹ {t("prev")}</Link>}
                  <span className="px-3 py-2 text-sm">{page} / {pages}</span>
                  {page < pages && <Link href={qs({ page: String(page + 1) })} className="btn text-sm">{t("next")} ›</Link>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
