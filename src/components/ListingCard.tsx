import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { coverUrl, type ListingCardData } from "@/lib/listings";
import type { CompatResult } from "@/lib/compat";
import { districtName } from "@/lib/districts";
import { stationName } from "@/lib/mrt";
import CompatPill from "./CompatPill";
import { HouseholdLine } from "./Household";

export default async function ListingCard({ l, locale, compat = null }: { l: ListingCardData; locale: string; compat?: CompatResult | null }) {
  const t = await getTranslations("listing");
  const tb = await getTranslations("badge");
  const cover = coverUrl(l);
  const station = stationName(l.nearestMrt, locale);
  const available = l.availableFrom <= new Date() ? t("availableNow") : t("availableFrom", { date: l.availableFrom });
  return (
    <Link href={`/listings/${l.id}`} className="card group block overflow-hidden transition hover:shadow-md">
      <div className="relative aspect-[4/3] bg-stone-200">
        {cover ? (
          <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-4xl text-stone-400">🏠</div>
        )}
        <div className="absolute left-2 top-2"><CompatPill c={compat} /></div>
        {l.status === "filled" && <span className="absolute right-2 top-2 chip bg-stone-800 text-white">{t("status.filled")}</span>}
        {l.demo && (
          <span className="absolute bottom-2 right-2 chip bg-white/90 font-medium text-stone-700 shadow-sm">
            {l.sourceUrl ? t("sourceBadge", { site: l.sourceSite ?? "PTT" }) : t("demoBadge")}
          </span>
        )}
      </div>
      <div className="p-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-bold text-teal-800">NT${l.rent.toLocaleString()}<span className="text-xs font-normal text-stone-500">{t("perMonth")}</span></span>
          <span className="text-xs text-stone-500">{available}</span>
        </div>
        <h3 className="mt-0.5 line-clamp-1 font-medium group-hover:text-teal-800">{l.title}</h3>
        <p className="mt-0.5 line-clamp-1 text-sm text-stone-600">
          {districtName(l.district, locale)}
          {station && ` · ${t("nearMrt", { station })}`}
        </p>
        <div className="mt-1"><HouseholdLine l={l} /></div>
        <div className="mt-2 flex flex-wrap gap-1">
          {l.canRegister && <span className="chip bg-emerald-50 text-emerald-800">{tb("register")}</span>}
          {l.canTaxDeclare && <span className="chip bg-emerald-50 text-emerald-800">{tb("tax")}</span>}
          {l.canSubsidy && <span className="chip bg-emerald-50 text-emerald-800">{tb("subsidy")}</span>}
        </div>
      </div>
    </Link>
  );
}
