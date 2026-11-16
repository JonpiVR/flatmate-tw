import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function SafetyTips({ compact = false }: { compact?: boolean }) {
  const t = await getTranslations("safety");
  const tips = ["deposit", "contract", "abroad", "visit", "chat"] as const;
  return (
    <div className="card border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="mb-2 font-semibold">🛡 {t("title")}</p>
      <ul className="list-disc space-y-1 pl-5">
        {(compact ? tips.slice(0, 3) : tips).map((k) => <li key={k}>{t(`tip.${k}`)}</li>)}
      </ul>
      {compact && <Link href="/safety" className="mt-2 inline-block underline">{t("more")}</Link>}
    </div>
  );
}
