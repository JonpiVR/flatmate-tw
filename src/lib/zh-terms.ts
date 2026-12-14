import { DISTRICTS } from "./districts";
import { AREAS, CITIES, KINDS, translate } from "./place-names";

// English names for city, area and room type as written in Taiwanese room posts. Works without the AI.
export function cityName(raw: string | null, locale: string) {
  return locale === "en" ? translate(CITIES, raw) ?? raw : raw;
}

export function areaName(raw: string | null, locale: string) {
  if (locale !== "en" || !raw) return raw;
  const r = raw.replace(/區$/, "");
  return DISTRICTS.find((d) => d.zh.replace(/區$/, "") === r)?.en ?? translate(AREAS, raw) ?? raw;
}

export function kindName(raw: string | null, locale: string) {
  return locale === "en" ? translate(KINDS, raw) ?? raw : raw;
}

/** A searched place: a city (台北) or an area (林口). */
export function placeName(raw: string | null, locale: string) {
  if (locale !== "en" || !raw) return raw;
  return translate(CITIES, raw) ?? areaName(raw, locale);
}
