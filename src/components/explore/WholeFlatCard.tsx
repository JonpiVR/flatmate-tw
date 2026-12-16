import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import Avatar from "@/components/Avatar";

// A whole flat the agents found, as drawn in the "Concept: whole flats + lobby" art: price per person,
// the judge's quote, seats per bedroom from the post, and a way into a lobby.

export type RoomSeat = { room: string; seats: number; bed: "double" | "single" | null; quote: string | null };
export type WholeFlat = {
  id: string;
  title: string;
  titleEn: string | null;
  rentMin: number | null;
  sizePing: unknown;
  bedrooms: number | null;
  livingRooms: number | null;
  bathrooms: number | null;
  depositMonths: number | null;
  genderRule: string | null;
  offerQuote: string | null;
  roomSeats: unknown;
  seatsTotal: number | null;
  photos: unknown;
  checkStatus: string;
  sourceUrl: string;
};
export type OpenLobby = { id: string; taken: number; seats: number; members: { name: string; avatarUrl: string | null }[] } | null;

const Check = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
);
const HomeIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11l9-8 9 8M5 10v10h14V10" /></svg>
);
export const UsersIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></svg>
);

export const seatsOf = (f: Pick<WholeFlat, "roomSeats" | "seatsTotal" | "bedrooms">) => f.seatsTotal ?? f.bedrooms ?? null;
export const perPerson = (f: Pick<WholeFlat, "rentMin" | "roomSeats" | "seatsTotal" | "bedrooms">) => {
  const n = seatsOf(f);
  return f.rentMin != null && n ? Math.round(f.rentMin / n) : null;
};
export const layoutText = (f: Pick<WholeFlat, "bedrooms" | "livingRooms" | "bathrooms">) =>
  f.bedrooms ? `${f.bedrooms}房${f.livingRooms != null ? `${f.livingRooms}廳` : ""}${f.bathrooms != null ? `${f.bathrooms}衛` : ""}` : null;
/** "master bedroom" when the post's quote names the 主臥/大房, else its number. */
export const isMaster = (r: RoomSeat) => !!r.quote && /主臥|大房/.test(r.quote);

export async function WholeFlatCard({ f, locale, lobby, compact = false }: { f: WholeFlat; locale: string; lobby: OpenLobby; compact?: boolean }) {
  const t = await getTranslations("explore");
  const pics = (f.photos as { src?: string }[] | null) ?? [];
  const photo = pics.find((p) => p.src)?.src;
  const seats = seatsOf(f) ?? 0;
  const each = perPerson(f);
  const rooms = ((f.roomSeats as RoomSeat[] | null) ?? []).filter((r) => r && typeof r.seats === "number");
  const doubles = rooms.filter((r) => r.seats > 1);
  const mattress = doubles.some((r) => r.bed === "single");
  const layout = layoutText(f);
  const title = locale === "en" && f.titleEn ? f.titleEn : f.title;
  const n = (x: number) => x.toLocaleString(locale === "en" ? "en-US" : "zh-TW");
  const fits =
    doubles.length === 0 ? null
    : doubles.length === rooms.length ? t("seatsAllFit2", { n: seats })
    : doubles.length === 1 ? t("seatsRoomFits2", { n: seats, room: isMaster(doubles[0]) ? t("masterBedroom") : t("bedroomN", { n: rooms.indexOf(doubles[0]) + 1 }) })
    : t("seatsRoomsFit2", { n: seats, k: doubles.length });
  const gender = f.genderRule === "female" ? t("lobbyFemale") : f.genderRule === "male" ? t("lobbyMale") : null;
  const canLobby = seats >= 2;

  return (
    <article className="card flex flex-col overflow-hidden">
      <div className={`relative bg-stone-200 ${compact ? "aspect-video" : "aspect-video sm:aspect-[4/3]"}`}>
        {photo ? <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-4xl text-stone-400">🏠</div>}
        <span className="chip absolute left-2 top-2 bg-teal-700 font-medium text-white"><Check /> {t("checked")}</span>
        <span className="chip absolute right-2 top-2 bg-stone-900 font-semibold text-white"><HomeIcon /> {t("wholeChip", { n: f.bedrooms ?? "?" })}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div>
          <h3 className="text-[17px] font-semibold leading-snug" lang={title === f.title ? "zh-TW" : undefined}>{title}</h3>
          {title !== f.title && <p className="mt-0.5 text-xs text-stone-400" lang="zh-TW">{f.title}</p>}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          {f.rentMin != null && <span className="text-[15px] text-stone-600">NT${n(f.rentMin)}{t("perMonth")}</span>}
          {each != null && <span className="text-[22px] font-bold text-teal-800">{t("each", { n: n(each) })}</span>}
          {seats > 0 && <span className="text-xs text-stone-500">{t("splitWays", { n: seats })}</span>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {f.sizePing != null && <span className="chip">{t("size", { n: Number(f.sizePing) })}</span>}
          {layout && <span className="chip">{layout}</span>}
          {f.depositMonths != null && <span className="chip">{t("deposit", { n: f.depositMonths })}</span>}
        </div>
        {f.offerQuote && (
          <div className="border-l-[3px] border-teal-200 py-0.5 pl-2.5 text-xs text-stone-600">
            <span className="font-semibold text-teal-800">{t("judge", { n: f.bedrooms ?? "?" })}</span> – {t("fromPost")} <span lang="zh-TW">「{f.offerQuote}」</span>
          </div>
        )}
        {(fits || mattress) && (
          <div className="flex flex-wrap gap-1.5">
            {fits && <span className="chip bg-teal-50 text-teal-800"><UsersIcon size={12} />{fits}</span>}
            {mattress && <span className="chip bg-amber-50 text-amber-800">{t("mattress")}</span>}
          </div>
        )}
        {gender && <div><span className="chip bg-pink-50 text-pink-800">{gender}</span></div>}
        {lobby && (
          <div className="flex items-center gap-2 rounded-xl bg-teal-50 px-2.5 py-2 text-[13px] text-teal-800">
            <span className="flex">
              {lobby.members.slice(0, 4).map((m, i) => (
                <span key={i} className={i ? "-ml-1.5" : ""}><Avatar url={m.avatarUrl} name={m.name} size={22} /></span>
              ))}
            </span>
            <span><strong>{t("lobbyOpen")}</strong> · {t("seatsTaken", { n: lobby.taken, m: lobby.seats })}</span>
          </div>
        )}
        <div className="mt-auto flex gap-2 pt-1">
          {lobby ? (
            <Link href={`/lobbies/${lobby.id}`} className="btn-primary min-h-11 flex-1 text-sm">{t("joinLobby")}</Link>
          ) : canLobby ? (
            <Link href={`/lobbies/new?flat=${f.id}`} className="btn-primary min-h-11 flex-1 gap-1.5 text-sm"><UsersIcon />{t("startLobby")}</Link>
          ) : null}
          <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="btn min-h-11 flex-1 text-sm">{t("viewFlat")}</a>
        </div>
      </div>
    </article>
  );
}
