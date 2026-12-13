import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { autoCheckProfile } from "@/lib/trust";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { AGE_RANGES, GENDERS, COOKING, GUESTS, isOneOf, LANGUAGES, NOISE, PETS, SLEEP, SMOKING, WFH } from "@/lib/options";
import { ChoiceChips, Field } from "@/components/Choice";
import AvatarUpload from "@/components/AvatarUpload";

async function save(form: FormData) {
  "use server";
  const locale = String(form.get("locale"));
  const user = await requireUser(locale);
  const pick = <T extends readonly string[]>(arr: T, k: string) => {
    const v = form.get(k);
    return isOneOf(arr, v) ? v : null;
  };
  const text = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max) || null;
  const clean = Number(form.get("cleanliness"));
  const data = {
    birthYearRange: pick(AGE_RANGES, "age"),
    gender: pick(GENDERS, "gender"),
    occupation: text("occupation", 80),
    school: text("school", 80),
    bio: text("bio", 1000),
    lookingFor: text("lookingFor", 300),
    languages: form.getAll("languages").filter((l) => isOneOf(LANGUAGES, l)) as string[],
    sleepSchedule: pick(SLEEP, "sleepSchedule"),
    cleanliness: clean >= 1 && clean <= 5 ? clean : null,
    cooking: pick(COOKING, "cooking"),
    guests: pick(GUESTS, "guests"),
    noise: pick(NOISE, "noise"),
    wfh: pick(WFH, "wfh"),
    smoking: pick(SMOKING, "smoking"),
    pets: pick(PETS, "pets"),
  };
  const name = text("name", 40);
  if (name) await db.user.update({ where: { id: user.id }, data: { name } });
  await db.profile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
  void autoCheckProfile(user.id); // background fake-profile check (rules + AI)
  const next = String(form.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : `/${locale}/users/${user.id}?saved=1`);
}

export default async function ProfileEdit({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ welcome?: string; next?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale);
  const p = await db.profile.findUnique({ where: { userId: user.id } });
  const { welcome, next } = await searchParams;
  const t = await getTranslations("profile");
  const o = await getTranslations("opt");
  const opts = (arr: readonly string[], ns: string) => arr.map((v) => ({ value: v, label: o(`${ns}.${v}`) }));

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">{t("editTitle")}</h1>
      {welcome && <p className="mb-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{t("welcomeHint")}</p>}
      <form action={save} className="flex flex-col gap-6">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="next" value={next ?? (welcome ? `/${locale}/verify?next=/` : "")} />
        <section className="card flex flex-col gap-5 p-5">
          <h2 className="font-semibold">{t("about")}</h2>
          <AvatarUpload url={user.avatarUrl} name={user.name} />
          <label className="label">
            {t("name")}
            <input name="name" defaultValue={user.name} maxLength={40} required className="input" />
          </label>
          <Field label={t("gender")} hint={t("genderHint")}>
            <ChoiceChips name="gender" options={opts(GENDERS, "gender")} value={p?.gender} />
          </Field>
          <Field label={t("age")}>
            <ChoiceChips name="age" options={opts(AGE_RANGES, "age")} value={p?.birthYearRange} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="label">
              {t("occupation")}
              <input name="occupation" defaultValue={p?.occupation ?? ""} maxLength={80} className="input" placeholder={t("occupationPh")} />
            </label>
            <label className="label">
              {t("school")}
              <input name="school" defaultValue={p?.school ?? ""} maxLength={80} className="input" placeholder={t("schoolPh")} />
            </label>
          </div>
          <Field label={t("languages")}>
            <ChoiceChips name="languages" multiple options={opts(LANGUAGES, "lang")} value={p?.languages ?? []} />
          </Field>
          <label className="label">
            {t("lookingFor")}
            <textarea name="lookingFor" rows={2} maxLength={300} defaultValue={p?.lookingFor ?? ""} className="input" placeholder={t("lookingForPh")} />
            <span className="hint">{t("lookingForHint")}</span>
          </label>
          <label className="label">
            {t("bio")}
            <textarea name="bio" rows={4} maxLength={1000} defaultValue={p?.bio ?? ""} className="input" placeholder={t("bioPh")} />
          </label>
        </section>

        <section className="card flex flex-col gap-5 p-5">
          <div>
            <h2 className="font-semibold">{t("lifestyle")}</h2>
            <p className="hint">{t("lifestyleHint")}</p>
          </div>
          <Field label={t("sleepSchedule")}><ChoiceChips name="sleepSchedule" options={opts(SLEEP, "sleep")} value={p?.sleepSchedule} /></Field>
          <Field label={t("cleanliness")} hint={t("cleanlinessHint")}>
            <ChoiceChips name="cleanliness" options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }))} value={p?.cleanliness ? String(p.cleanliness) : null} />
          </Field>
          <Field label={t("cooking")}><ChoiceChips name="cooking" options={opts(COOKING, "freq")} value={p?.cooking} /></Field>
          <Field label={t("guests")}><ChoiceChips name="guests" options={opts(GUESTS, "freq")} value={p?.guests} /></Field>
          <Field label={t("noise")}><ChoiceChips name="noise" options={opts(NOISE, "noise")} value={p?.noise} /></Field>
          <Field label={t("wfh")}><ChoiceChips name="wfh" options={opts(WFH, "wfh")} value={p?.wfh} /></Field>
          <Field label={t("smoking")}><ChoiceChips name="smoking" options={opts(SMOKING, "smoking")} value={p?.smoking} /></Field>
          <Field label={t("pets")}><ChoiceChips name="pets" options={opts(PETS, "pets")} value={p?.pets} /></Field>
        </section>
        <button className="btn-primary">{t("save")}</button>
      </form>
    </main>
  );
}
