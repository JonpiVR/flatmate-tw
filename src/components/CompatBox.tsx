import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { CompatResult } from "@/lib/compat";

export default async function CompatBox({ c, loggedIn, hasProfile, listingId }: { c: CompatResult | null; loggedIn: boolean; hasProfile: boolean; listingId: string }) {
  const t = await getTranslations("compat");
  const tp = await getTranslations("profile");
  if (!loggedIn || !hasProfile) {
    return (
      <div className="card bg-teal-50 p-4 text-sm">
        <p className="mb-2 font-semibold text-teal-900">{t("title")}</p>
        <p className="mb-3 text-teal-900">{loggedIn ? t("needProfile") : t("needLogin")}</p>
        <Link href={loggedIn ? `/profile?next=/listings/${listingId}` : "/login"} className="btn-primary w-full text-sm">
          {loggedIn ? t("completeProfile") : t("login")}
        </Link>
      </div>
    );
  }
  if (!c || (c.score === null && !c.conflicts.length)) {
    return (
      <div className="card p-4 text-sm">
        <p className="font-semibold">{t("title")}</p>
        <p className="text-stone-600">{t("notEnough")}</p>
      </div>
    );
  }
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <p className="font-semibold">{t("title")}</p>
        {c.score !== null && <span className="text-2xl font-bold text-teal-700">{c.score}</span>}
      </div>
      {c.conflicts.length > 0 && (
        <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">⚠ {c.conflicts.map((k) => t(`conflictLong.${k}`)).join(" ")}</p>
      )}
      <ul className="mt-3 flex flex-col gap-1.5">
        {c.details.map((d) => (
          <li key={d.attr} className="flex items-center gap-2 text-sm">
            <span className="w-28 shrink-0 text-stone-600">{tp(d.attr)}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-200">
              <span className="block h-full rounded-full bg-teal-600" style={{ width: `${Math.round(d.match * 100)}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <p className="hint mt-3">{t("explain")}</p>
    </div>
  );
}
