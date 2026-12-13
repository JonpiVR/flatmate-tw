import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

type Reasons = { summary?: string | null; flags?: { title: string; evidence?: string; why?: string }[]; signals?: { id: string; positive: boolean }[] } | null;

/** Result of the automatic scam check (rules + AI), shown on the listing page. */
export default async function SafetyBadge({
  listingId, level, reasons, checkedAt, isOwner, isAdmin,
}: { listingId: string; level: string | null; reasons: unknown; checkedAt: Date | null; isOwner: boolean; isAdmin: boolean }) {
  const t = await getTranslations("safetyCheck");
  const r = reasons as Reasons;
  const flags = r?.flags ?? [];
  const negSignals = (r?.signals ?? []).filter((s) => !s.positive);
  const style =
    level === "high" ? "bg-red-50 ring-red-200 text-red-950" :
    level === "medium" ? "bg-amber-50 ring-amber-200 text-amber-950" :
    level === "low" || level === "approved" ? "bg-emerald-50 ring-emerald-200 text-emerald-950" :
    "bg-stone-50 ring-stone-200 text-stone-700";
  const icon = level === "high" ? "⛔" : level === "medium" ? "⚠️" : level === "low" || level === "approved" ? "✅" : "🛡️";
  const showDetails = level === "medium" || ((isOwner || isAdmin) && level === "high");

  return (
    <div className={`rounded-2xl p-4 text-sm ring-1 ${style}`}>
      <div className="font-semibold">{icon} {t(`title.${level ?? "none"}`)}</div>
      <p className="mt-1 opacity-80">{isOwner && level === "high" ? t("ownerHigh") : t(`text.${level ?? "none"}`)}</p>
      {showDetails && (flags.length > 0 || negSignals.length > 0) && (
        <ul className="mt-2 flex list-disc flex-col gap-0.5 pl-5">
          {flags.slice(0, 4).map((f, i) => <li key={i}>{f.title}</li>)}
          {!flags.length && negSignals.map((s) => <li key={s.id}>{t(`signal.${s.id}`)}</li>)}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs opacity-70">
        <span>{checkedAt ? t("checked") : t("notChecked")}</span>
        <Link href={`/safety/check?listing=${listingId}`} className="underline">{t("details")}</Link>
      </div>
    </div>
  );
}
