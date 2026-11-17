"use client";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { saveListing } from "@/app/actions/listing";
import { DISTRICTS } from "@/lib/districts";
import { MRT_LINES, MRT_STATIONS } from "@/lib/mrt";
import { CONTRACT_TYPES, GENDERS, HOUSEHOLD_GENDER, LANGUAGES, SHARED_SPACES } from "@/lib/options";

export type ListingFormValues = {
  id?: string;
  title?: string;
  description?: string;
  rent?: number;
  deposit?: number | null;
  utilitiesNote?: string | null;
  electricityPerKwh?: string | null;
  sizePing?: string | null;
  availableFrom?: string;
  minStayMonths?: number | null;
  furnished?: boolean;
  district?: string;
  nearestMrt?: string | null;
  address?: string | null;
  flatmateCount?: number;
  sharedSpaces?: string[];
  languages?: string[];
  householdGender?: string | null;
  canRegister?: boolean;
  canTaxDeclare?: boolean;
  canSubsidy?: boolean;
  contractType?: string;
  ownerLivesHere?: boolean;
  flatmateRows?: { gender: string | null; age: number | null; note: string | null }[];
  seekingAgeMin?: number | null;
  seekingAgeMax?: number | null;
};

function Chips({ name, values, options, multiple }: { name: string; values: string[]; options: { v: string; l: string }[]; multiple?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.v} className="cursor-pointer">
          <input type={multiple ? "checkbox" : "radio"} name={name} value={o.v} defaultChecked={values.includes(o.v)} className="peer sr-only" />
          <span className="inline-block rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm peer-checked:border-teal-700 peer-checked:bg-teal-700 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-teal-600/40">
            {o.l}
          </span>
        </label>
      ))}
    </div>
  );
}

function Toggle({ name, label, hint, checked }: { name: string; label: string; hint?: string; checked?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3 has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-1 h-4 w-4 accent-teal-700" />
      <span className="flex flex-col">
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className="hint">{hint}</span>}
      </span>
    </label>
  );
}

export default function ListingForm({ v, locale }: { v: ListingFormValues; locale: string }) {
  const t = useTranslations("listingForm");
  const o = useTranslations("opt");
  const tb = useTranslations("badge");
  const [error, setError] = useState<{ msg: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const emptyRow = { gender: null, age: null, note: null };
  const [rows, setRows] = useState(v.flatmateRows?.length ? v.flatmateRows : [emptyRow]);
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const name = (d: { zh: string; en: string }) => (locale === "en" ? d.en : d.zh);
  const err = (f: string) => (error?.field === f ? "border-red-500" : "");

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await saveListing(fd);
          if (r?.error) {
            setError({ msg: t(`errors.${r.error}`), field: r.field });
            if (r.field) document.getElementsByName(r.field)[0]?.scrollIntoView({ block: "center" });
          }
        });
      }}
    >
      <input type="hidden" name="locale" value={locale} />
      {v.id && <input type="hidden" name="id" value={v.id} />}

      <section className="card flex flex-col gap-4 p-5">
        <h2 className="font-semibold">{t("sectionRoom")}</h2>
        <label className="label">
          {t("title")}
          <input name="title" required minLength={4} maxLength={80} defaultValue={v.title} className={`input ${err("title")}`} placeholder={t("titlePh")} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="label">
            {t("rent")}
            <input name="rent" required inputMode="numeric" pattern="[0-9,]*" defaultValue={v.rent} className={`input ${err("rent")}`} placeholder="12000" />
          </label>
          <label className="label">
            {t("deposit")}
            <input name="deposit" inputMode="numeric" pattern="[0-9,]*" defaultValue={v.deposit ?? ""} className="input" placeholder="24000" />
          </label>
          <label className="label">
            {t("sizePing")}
            <input name="sizePing" inputMode="decimal" defaultValue={v.sizePing ?? ""} className="input" placeholder="5" />
          </label>
          <label className="label">
            {t("electricity")}
            <input name="electricityPerKwh" inputMode="decimal" defaultValue={v.electricityPerKwh ?? ""} className="input" placeholder="5" />
          </label>
        </div>
        <label className="label">
          {t("utilities")}
          <input name="utilitiesNote" maxLength={300} defaultValue={v.utilitiesNote ?? ""} className="input" placeholder={t("utilitiesPh")} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="label">
            {t("availableFrom")}
            <input name="availableFrom" type="date" required defaultValue={v.availableFrom ?? today} className={`input ${err("availableFrom")}`} />
          </label>
          <label className="label">
            {t("minStay")}
            <input name="minStayMonths" inputMode="numeric" pattern="[0-9]*" defaultValue={v.minStayMonths ?? ""} className="input" placeholder="6" />
          </label>
        </div>
        <Toggle name="furnished" label={t("furnished")} checked={v.furnished} />
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <h2 className="font-semibold">{t("sectionApartment")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">
            {t("district")}
            <select name="district" required defaultValue={v.district ?? ""} className={`input ${err("district")}`}>
              <option value="" disabled>{t("choose")}</option>
              <optgroup label={t("taipei")}>
                {DISTRICTS.filter((d) => d.city === "taipei").map((d) => <option key={d.id} value={d.id}>{name(d)}</option>)}
              </optgroup>
              <optgroup label={t("newTaipei")}>
                {DISTRICTS.filter((d) => d.city === "newtaipei").map((d) => <option key={d.id} value={d.id}>{name(d)}</option>)}
              </optgroup>
            </select>
          </label>
          <label className="label">
            {t("mrt")}
            <select name="nearestMrt" defaultValue={v.nearestMrt ?? ""} className="input">
              <option value="">{t("noMrt")}</option>
              {MRT_LINES.map((line) => (
                <optgroup key={line.id} label={name(line)}>
                  {MRT_STATIONS.filter((s) => s.lines.includes(line.id)).map((s) => (
                    <option key={`${line.id}-${s.id}`} value={s.id}>{name(s)}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
        <label className="label">
          {t("address")}
          <input name="address" maxLength={200} defaultValue={v.address ?? ""} className="input" placeholder={t("addressPh")} />
          <span className="hint">🔒 {t("addressHint")}</span>
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{t("sharedSpaces")}</span>
          <Chips name="sharedSpaces" multiple values={v.sharedSpaces ?? []} options={SHARED_SPACES.map((s) => ({ v: s, l: o(`space.${s}`) }))} />
        </div>
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <div>
          <h2 className="font-semibold">{t("sectionPeople")}</h2>
          <p className="hint">{t("peopleHint")}</p>
        </div>
        <label className="label w-40">
          {t("flatmateCount")}
          <input name="flatmateCount" type="number" min={0} max={20} required defaultValue={v.flatmateCount ?? 1} className="input" />
        </label>
        <Toggle name="ownerLivesHere" label={t("ownerLivesHere")} hint={t("ownerLivesHereHint")} checked={v.ownerLivesHere ?? true} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("flatmateNotes")}</span>
          <span className="hint -mt-1">{t("flatmateRowsHint")}</span>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[96px_72px_1fr] gap-2">
              <select name="flatmateGender" defaultValue={r.gender ?? ""} className="input px-2" aria-label={t("flatmateGender")}>
                <option value="">–</option>
                {GENDERS.map((g) => <option key={g} value={g}>{o(`gender.${g}`)}</option>)}
              </select>
              <input name="flatmateAge" type="number" min={16} max={99} defaultValue={r.age ?? ""} placeholder={t("flatmateAge")} className="input px-2" aria-label={t("flatmateAge")} />
              <input name="flatmateNote" defaultValue={r.note ?? ""} maxLength={300} className="input" placeholder={t("flatmateNotePh")} />
            </div>
          ))}
          {rows.length < 8 && (
            <button type="button" className="self-start text-sm text-teal-700 underline" onClick={() => setRows([...rows, emptyRow])}>
              + {t("addFlatmate")}
            </button>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{t("languages")}</span>
          <Chips name="languages" multiple values={v.languages ?? []} options={LANGUAGES.map((l) => ({ v: l, l: o(`lang.${l}`) }))} />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{t("householdGender")}</span>
          <Chips name="householdGender" values={[v.householdGender ?? "any"]} options={HOUSEHOLD_GENDER.map((g) => ({ v: g, l: o(`hhGender.${g}`) }))} />
          <span className="hint">{t("householdGenderHint")}</span>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{t("seekingAge")}</span>
          <div className="flex items-center gap-2">
            <input name="seekingAgeMin" type="number" min={16} max={99} defaultValue={v.seekingAgeMin ?? ""} placeholder="18" className="input w-24" />
            <span>–</span>
            <input name="seekingAgeMax" type="number" min={16} max={99} defaultValue={v.seekingAgeMax ?? ""} placeholder="35" className="input w-24" />
          </div>
          <span className="hint">{t("seekingAgeHint")}</span>
        </div>
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <div>
          <h2 className="font-semibold">{t("sectionConditions")}</h2>
          <p className="hint">{t("conditionsHint")}</p>
        </div>
        <Toggle name="canRegister" label={tb("register")} hint={t("registerHint")} checked={v.canRegister} />
        <Toggle name="canTaxDeclare" label={tb("tax")} hint={t("taxHint")} checked={v.canTaxDeclare} />
        <Toggle name="canSubsidy" label={tb("subsidy")} hint={t("subsidyHint")} checked={v.canSubsidy} />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("contractType")}</span>
          {CONTRACT_TYPES.map((c) => (
            <label key={c} className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3 has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50">
              <input type="radio" name="contractType" value={c} required defaultChecked={(v.contractType ?? "") === c} className="mt-1 accent-teal-700" />
              <span className="flex flex-col">
                <span className="text-sm font-medium">{tb(`contract.${c}`)}</span>
                <span className="hint">{t(`contractHint.${c}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="card flex flex-col gap-2 p-5">
        <label className="label">
          {t("description")}
          <textarea name="description" required minLength={20} maxLength={4000} rows={7} defaultValue={v.description} className={`input ${err("description")}`} placeholder={t("descriptionPh")} />
        </label>
      </section>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.msg}</p>}
      <button disabled={pending} className="btn-primary sticky bottom-20 z-10 py-3 shadow-lg md:bottom-4">
        {pending ? t("saving") : v.id ? t("saveChanges") : t("continueToPhotos")}
      </button>
    </form>
  );
}
