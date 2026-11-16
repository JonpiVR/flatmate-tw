import type { Profile } from "@prisma/client";
import { getTranslations } from "next-intl/server";

/** Lifestyle chips for a profile. */
export default async function ProfileFacts({ p }: { p: Profile | null }) {
  if (!p) return null;
  const t = await getTranslations("opt");
  const tp = await getTranslations("profile");
  const rows: [string, string | null][] = [
    [tp("sleepSchedule"), p.sleepSchedule && t(`sleep.${p.sleepSchedule}`)],
    [tp("cleanliness"), p.cleanliness ? `${p.cleanliness}/5` : null],
    [tp("cooking"), p.cooking && t(`freq.${p.cooking}`)],
    [tp("guests"), p.guests && t(`freq.${p.guests}`)],
    [tp("noise"), p.noise && t(`noise.${p.noise}`)],
    [tp("wfh"), p.wfh && t(`wfh.${p.wfh}`)],
    [tp("smoking"), p.smoking && t(`smoking.${p.smoking}`)],
    [tp("pets"), p.pets && t(`pets.${p.pets}`)],
  ];
  const shown = rows.filter((r) => r[1]);
  return (
    <div className="flex flex-col gap-3">
      {p.languages.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {p.languages.map((l) => (
            <span key={l} className="chip bg-teal-50 text-teal-800">{t(`lang.${l}`)}</span>
          ))}
        </div>
      )}
      {shown.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
          {shown.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2 border-b border-stone-100 py-1">
              <dt className="text-stone-500">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
