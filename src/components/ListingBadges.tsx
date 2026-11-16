import { getTranslations } from "next-intl/server";

type L = { canRegister: boolean; canTaxDeclare: boolean; canSubsidy: boolean; contractType: string };

/** Taiwan-specific rental conditions as badges. */
export default async function ListingBadges({ l, compact = false }: { l: L; compact?: boolean }) {
  const t = await getTranslations("badge");
  const items: { key: string; ok: boolean }[] = [
    { key: "register", ok: l.canRegister },
    { key: "tax", ok: l.canTaxDeclare },
    { key: "subsidy", ok: l.canSubsidy },
  ];
  const contractColor =
    l.contractType === "separate" ? "bg-emerald-50 text-emerald-800" : l.contractType === "sublet_consent" ? "bg-sky-50 text-sky-800" : "bg-amber-50 text-amber-800";
  return (
    <div className="flex flex-wrap gap-1.5">
      {items
        .filter((i) => i.ok || !compact)
        .map((i) => (
          <span key={i.key} className={`chip ${i.ok ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-400 line-through"}`}>
            {i.ok ? "✓" : "✗"} {t(i.key)}
          </span>
        ))}
      <span className={`chip ${contractColor}`}>{t(`contract.${l.contractType}`)}</span>
    </div>
  );
}
