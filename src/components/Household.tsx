import { getTranslations } from "next-intl/server";

// WG-Gesucht-style household summary: one icon per person (colour = gender), ages, who is wanted.

type Gender = "female" | "male" | "diverse" | null;
type Member = { gender: Gender; min: number | null; max: number | null };

const BUCKETS: Record<string, [number, number | null]> = {
  u20: [18, 19],
  "20_24": [20, 24],
  "25_29": [25, 29],
  "30_34": [30, 34],
  "35_39": [35, 39],
  "40p": [40, null],
};

type L = {
  flatmateCount: number;
  householdGender: string | null;
  seekingAgeMin?: number | null;
  seekingAgeMax?: number | null;
  flatmates: {
    gender?: string | null;
    age?: number | null;
    user?: { profile: { gender?: string | null; birthYearRange?: string | null } | null } | null;
  }[];
};

const asGender = (g: string | null | undefined): Gender => (g === "female" || g === "male" || g === "diverse" ? g : null);

export function householdMembers(l: L): Member[] {
  const m: Member[] = l.flatmates.map((f) => {
    if (f.user) {
      const b = f.user.profile?.birthYearRange ? BUCKETS[f.user.profile.birthYearRange] : undefined;
      return { gender: asGender(f.user.profile?.gender), min: b?.[0] ?? null, max: b?.[1] ?? b?.[0] ?? null };
    }
    return { gender: asGender(f.gender), min: f.age ?? null, max: f.age ?? null };
  });
  while (m.length < l.flatmateCount) m.push({ gender: null, min: null, max: null });
  return m;
}

const COLORS: Record<string, string> = {
  female: "text-rose-500",
  male: "text-sky-600",
  diverse: "text-violet-500",
  unknown: "text-stone-400",
};

export function PersonIcon({ gender, size = 22, free = false }: { gender: Gender; size?: number; free?: boolean }) {
  if (free) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="text-teal-600" aria-hidden>
        <circle cx="12" cy="6.5" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.2 1.6" />
        <path d="M5 21c0-4.5 3.1-7.5 7-7.5s7 3 7 7.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.2 1.6" strokeLinecap="round" />
      </svg>
    );
  }
  const c = COLORS[gender ?? "unknown"];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={c} aria-hidden>
      <circle cx="12" cy="6.2" r="3.8" fill="currentColor" />
      {gender === "female" ? (
        <path d="M12 11.2c-2.6 0-4.3 1.9-5 4.4L5.5 21h13l-1.5-5.4c-.7-2.5-2.4-4.4-5-4.4z" fill="currentColor" />
      ) : (
        <path d="M5.5 21v-3.5c0-3.4 2.9-6 6.5-6s6.5 2.6 6.5 6V21z" fill="currentColor" />
      )}
    </svg>
  );
}

function ageRange(ms: Member[]): [number, number] | null {
  const mins = ms.map((m) => m.min).filter((v): v is number => v !== null);
  const maxs = ms.map((m) => m.max ?? m.min).filter((v): v is number => v !== null);
  if (!mins.length) return null;
  return [Math.min(...mins), Math.max(...maxs)];
}

/** Compact one-liner for listing cards: icons + "3-person flatshare" + ages. */
export async function HouseholdLine({ l }: { l: L }) {
  const t = await getTranslations("household");
  const ms = householdMembers(l);
  const ages = ageRange(ms);
  return (
    <div className="flex items-center gap-1.5 text-sm text-stone-600">
      <span className="flex items-center">
        {ms.slice(0, 6).map((m, i) => (
          <PersonIcon key={i} gender={m.gender} size={18} />
        ))}
        <PersonIcon gender={null} free size={18} />
      </span>
      <span>{t("total", { n: ms.length + 1 })}</span>
      {ages && <span className="text-stone-400">· {ages[0] === ages[1] ? t("age", { n: ages[0] }) : t("ages", { min: ages[0], max: ages[1] })}</span>}
    </div>
  );
}

/** Full box for the listing page: who lives here + who is wanted. */
export async function HouseholdBox({ l }: { l: L }) {
  const t = await getTranslations("household");
  const ms = householdMembers(l);
  const ages = ageRange(ms);
  const count = (g: Gender) => ms.filter((m) => m.gender === g).length;
  const parts = [
    count("female") && t("female", { n: count("female") }),
    count("male") && t("male", { n: count("male") }),
    count("diverse") && t("diverse", { n: count("diverse") }),
    count(null) && t("unknown", { n: count(null) }),
  ].filter(Boolean);
  const wanted = l.householdGender === "female" ? ["female"] : l.householdGender === "male" ? ["male"] : ["female", "male"];
  const sMin = l.seekingAgeMin, sMax = l.seekingAgeMax;
  const seekAge =
    sMin && sMax ? t("ages", { min: sMin, max: sMax }) : sMin ? t("agesFrom", { min: sMin }) : sMax ? t("agesTo", { max: sMax }) : t("anyAge");

  return (
    <div className="card grid gap-4 p-4 sm:grid-cols-2">
      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("livingHere")}</div>
        <div className="flex flex-wrap items-center gap-1">
          {ms.map((m, i) => (
            <PersonIcon key={i} gender={m.gender} size={30} />
          ))}
          <PersonIcon gender={null} free size={30} />
        </div>
        <p className="mt-2 text-sm">
          <span className="font-semibold">{t("total", { n: ms.length + 1 })}</span>
          {parts.length > 0 && <span className="text-stone-600"> · {parts.join(", ")}</span>}
        </p>
        {ages && (
          <p className="text-sm text-stone-600">{ages[0] === ages[1] ? t("age", { n: ages[0] }) : t("ages", { min: ages[0], max: ages[1] })}</p>
        )}
      </div>
      <div className="sm:border-l sm:border-stone-100 sm:pl-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("lookingFor")}</div>
        <div className="flex items-center gap-1">
          {wanted.map((g) => (
            <PersonIcon key={g} gender={g as Gender} size={30} />
          ))}
        </div>
        <p className="mt-2 text-sm">
          <span className="font-semibold">{t(`wanted.${l.householdGender ?? "any"}`)}</span>
          <span className="text-stone-600"> · {seekAge}</span>
        </p>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-stone-500 sm:col-span-2">
        <span className="flex items-center gap-1"><PersonIcon gender="female" size={14} />{t("legendFemale")}</span>
        <span className="flex items-center gap-1"><PersonIcon gender="male" size={14} />{t("legendMale")}</span>
        <span className="flex items-center gap-1"><PersonIcon gender="diverse" size={14} />{t("legendDiverse")}</span>
        <span className="flex items-center gap-1"><PersonIcon gender={null} free size={14} />{t("legendFree")}</span>
      </div>
    </div>
  );
}
