import { getTranslations } from "next-intl/server";

export type StripFlat = { title: string; titleEn: string | null; rentMin: number | null; sizePing: unknown; bedrooms: number | null; livingRooms: number | null; bathrooms: number | null; photos: unknown };

/** Photo + title + rent line of the flat a lobby is for. `seats` shows the price per person. */
export async function FlatStrip({ flat, locale, seats, compact = false }: { flat: StripFlat; locale: string; seats?: number; compact?: boolean }) {
  const t = await getTranslations("lobby");
  const photo = ((flat.photos as { src?: string }[] | null) ?? []).find((p) => p.src)?.src;
  const n = (x: number) => x.toLocaleString(locale === "en" ? "en-US" : "zh-TW");
  const layout = flat.bedrooms ? `${flat.bedrooms}房${flat.livingRooms != null ? `${flat.livingRooms}廳` : ""}${flat.bathrooms != null ? `${flat.bathrooms}衛` : ""}` : null;
  const title = locale === "en" && flat.titleEn ? flat.titleEn : flat.title;
  const facts = [
    flat.rentMin != null && t("perMonth", { n: n(flat.rentMin) }),
    flat.sizePing != null && t("ping", { n: Number(flat.sizePing) }),
    flat.bedrooms && (locale !== "en" && layout ? layout : t("bedroomsLayout", { n: flat.bedrooms, layout: layout ?? "" })),
  ].filter(Boolean);
  return (
    <div className="flex items-center gap-3">
      {photo ? (
        <img src={photo} alt="" className={`flex-none rounded-[10px] object-cover ${compact ? "h-14 w-[72px]" : "h-[72px] w-24"}`} />
      ) : (
        <div className={`flex flex-none items-center justify-center rounded-[10px] bg-stone-200 text-2xl ${compact ? "h-14 w-[72px]" : "h-[72px] w-24"}`}>🏠</div>
      )}
      <div className="min-w-0">
        <div className={`font-semibold ${compact ? "text-[15px]" : "text-[17px]"}`} lang={title === flat.title ? "zh-TW" : undefined}>{title}</div>
        <div className="text-[13px] text-stone-600">{facts.join(" · ")}</div>
        {seats && flat.rentMin != null ? <div className="text-[13px] font-semibold text-teal-800">{t("eachFor", { n: n(Math.round(flat.rentMin / seats)), k: seats })}</div> : null}
      </div>
    </div>
  );
}
