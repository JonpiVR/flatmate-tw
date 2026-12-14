import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { areaName, cityName, kindName } from "@/lib/zh-terms";

// Rooms the explorer agents saved (scripts/explorer). Users only search what is stored: no fetch happens here.
// Never select `contact` or anything address-like: this page is public.

type F = { max?: string; q?: string; flagged?: string };
const ASKABLE = ["flatmates", "sleepSchedule", "cleanliness", "guests", "noise", "petsAllowed", "smokingAllowed", "depositMonths", "cookingAllowed"];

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
  const q = f.q?.trim().replace(/區$/, "");

  const where: Prisma.ExternalListingWhereInput = {
    gone: false,
    ...(f.flagged ? {} : { checkStatus: { in: ["pass", "pass_on_retry"] } }),
    ...(Number.isFinite(max) ? { rentMin: { lte: max } } : {}),
    ...(q ? { OR: [{ districtRaw: { contains: q } }, { city: { contains: q } }, { title: { contains: q } }] } : {}),
  };
  const [rooms, last] = await Promise.all([
    db.externalListing.findMany({
      where,
      orderBy: [{ rentMin: "asc" }],
      take: 60,
      select: {
        id: true, title: true, titleEn: true, city: true, districtRaw: true, rentMin: true, rentMax: true, depositMonths: true, sizePing: true,
        kind: true, petsAllowed: true, cookingAllowed: true, smokingAllowed: true, unknown: true, photos: true,
        checkStatus: true, checkWarnings: true, sourceUrl: true,
      },
    }),
    db.externalListing.findFirst({ orderBy: { fetchedAt: "desc" }, select: { fetchedAt: true } }),
  ]);
  const fmt = (d: Date) => d.toLocaleString(locale === "en" ? "en-GB" : "zh-TW", { dateStyle: "medium", timeStyle: "short" });

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="mt-1 max-w-2xl text-sm text-stone-600">{t("intro")}</p>
      <p className="mt-2 text-xs text-stone-500">{last ? t("lastRun", { date: fmt(last.fetchedAt) }) : t("never")}</p>

      <form method="get" className="card mt-4 flex flex-wrap items-end gap-3 p-4">
        <label className="label w-36">
          {t("maxRent")}
          <input name="max" inputMode="numeric" defaultValue={f.max} placeholder="15000" className="input" />
        </label>
        <label className="label min-w-48 flex-1">
          {t("area")}
          <input name="q" defaultValue={f.q} className="input" />
        </label>
        <label className="flex items-center gap-2 pb-3 text-sm">
          <input type="checkbox" name="flagged" value="1" defaultChecked={!!f.flagged} className="h-4 w-4 accent-teal-700" /> {t("showFlagged")}
        </label>
        <button className="btn-primary">{t("search")}</button>
      </form>

      <p className="mt-4 text-sm text-stone-500">{t("count", { n: rooms.length })}</p>
      {rooms.length === 0 && <p className="card mt-3 p-6 text-center text-stone-600">{t("empty")}</p>}

      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rooms.map((r) => {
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
