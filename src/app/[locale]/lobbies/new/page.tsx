import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { LOBBY_DAYS, OFFER_HOURS, SEAT_HOURS, postGender, roomsOf } from "@/lib/lobby";
import { FlatStrip } from "@/components/lobby/FlatStrip";
import { PhoneBack } from "@/components/lobby/PhoneBack";
import { StartLobbyForm } from "@/components/lobby/StartLobbyForm";
import { CalIcon, ClockIcon, ShieldIcon, UsersIcon } from "@/components/lobby/icons";
import { LobbyError } from "@/components/lobby/LobbyError";

export const metadata = { robots: { index: false } };

// "Start a lobby" (concept board 2a): who can join, seats per bedroom from the post, the lobby rules.
export default async function NewLobby({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ flat?: string; e?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { flat: flatId = "", e } = await searchParams;
  const t = await getTranslations("lobby");
  const user = await getUser();
  const flat = await db.externalListing.findUnique({ where: { id: flatId } });
  if (!flat || flat.offerType !== "whole_flat" || flat.gone) notFound();
  const open = await db.lobbyRoom.findFirst({ where: { flatId, status: "open", expiresAt: { gt: new Date() } }, select: { id: true } });
  const rooms = roomsOf(flat);
  const fixed = postGender(flat.genderRule);
  const isMaster = (q: string | null) => !!q && /主臥|大房/.test(q);
  const rows = rooms.map((r, i) => ({
    name: i === 0 && isMaster(r.quote) ? t("masterBedroom") : t("bedroomN", { n: i + 1 }),
    quote: r.seats > 1 ? r.quote : null,
    max: r.seats,
    mattress: r.seats > 1 && r.bed === "single",
  }));

  const rules = (
    <div className="card p-4">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("rulesTitle")}</div>
      <div className="flex flex-col gap-2.5 text-[13px] text-stone-700">
        <div className="flex gap-2.5"><span className="text-teal-700"><ShieldIcon size={18} /></span><div><strong>{t("ruleEdu")}</strong> {user?.verifiedEduEmail ? t("youVerified") : <Link href="/settings" className="font-medium text-teal-700">{t("youNotVerified")}</Link>}</div></div>
        <div className="flex gap-2.5"><span className="text-teal-700"><ClockIcon size={18} /></span><div><strong>{t("ruleSeat", { h: SEAT_HOURS })}</strong> {t("ruleSeatText", { h: SEAT_HOURS })}</div></div>
        <div className="flex gap-2.5"><span className="text-teal-700"><UsersIcon size={18} /></span><div><strong>{t("ruleQueue")}</strong> {t("ruleQueueText", { h: OFFER_HOURS })}</div></div>
        <div className="flex gap-2.5"><span className="text-teal-700"><CalIcon size={18} /></span><div><strong>{t("ruleDays", { d: LOBBY_DAYS })}</strong> {t("ruleDaysText")}</div></div>
      </div>
    </div>
  );
  const text = {
    who: t("who"), mixed: t("mixed"), female: t("female"), male: t("male"), genderHint: t("genderHint"),
    genderFixed: fixed === "female" ? t("genderFixedFemale") : t("genderFixedMale"),
    seatsPerRoom: t("seatsPerRoom"), seatsHint: t("seatsHint"), seatsHintPhone: t("seatsHintPhone"), max2: t("max2"), max1: t("max1"),
    mattress: t("mattress"), fromPost: t("fromPost"), nothing: t("nothing2"), seat: t("seat"), seats: t("seats"),
    total: t.raw("total") as string, each: t.raw("each") as string, cancel: t("cancel"), open: t("openLobby"), opening: t("opening"),
  };

  return (
    <>
      <PhoneBack href={`/explore?type=whole`} title={t("startTitle")} locale={locale} user={user} />
      <main className="mx-auto max-w-6xl px-4 pb-40 pt-4 md:py-6">
        <div className="hidden items-center gap-2 text-[13px] text-stone-500 md:flex">
          <Link href="/explore?type=whole">{t("crumbExplore")}</Link> › {t("startTitle")}
        </div>
        <h1 className="mt-2 hidden text-[26px] font-bold md:block">{t("startTitle")}</h1>
        <p className="mt-0.5 hidden text-sm text-stone-600 md:block">{t("startIntro")}</p>
        {e && <LobbyError code={e} />}
        {open && (
          <p className="card mt-4 p-4 text-sm">
            {t("alreadyOpen")} <Link href={`/lobbies/${open.id}`} className="font-semibold text-teal-700">{t("joinLobby")} ›</Link>
          </p>
        )}
        <div className="mt-4 grid items-start gap-4 md:grid-cols-[2fr_1fr]">
          <div className="flex flex-col gap-4 md:gap-5 md:rounded-2xl md:border md:border-stone-200 md:bg-white md:px-6 md:py-5">
            <div className="card p-3 md:border-0 md:p-0">
              <FlatStrip flat={flat} locale={locale} compact />
            </div>
            <StartLobbyForm flatId={flat.id} locale={locale} rent={flat.rentMin} rooms={rows} fixedGender={fixed} t={text} cancelHref={`/${locale}/explore?type=whole`} />
          </div>
          {rules}
        </div>
      </main>
    </>
  );
}
