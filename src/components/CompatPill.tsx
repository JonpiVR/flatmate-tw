import { getTranslations } from "next-intl/server";
import type { CompatResult } from "@/lib/compat";

export default async function CompatPill({ c }: { c: CompatResult | null }) {
  if (!c) return null;
  const t = await getTranslations("compat");
  if (c.conflicts.length) return <span className="chip bg-red-50 text-red-700">⚠ {c.conflicts.map((k) => t(`conflict.${k}`)).join(", ")}</span>;
  if (c.score === null) return null;
  const color = c.score >= 75 ? "bg-emerald-600" : c.score >= 50 ? "bg-teal-600" : "bg-stone-500";
  return <span className={`chip ${color} font-semibold text-white`}>{t("pill", { score: c.score })}</span>;
}
