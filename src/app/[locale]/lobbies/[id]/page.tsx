import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { PUBLIC_URL } from "@/lib/config";
import { areaName } from "@/lib/zh-terms";
import { LOBBY_DAYS, OFFER_HOURS, SEAT_HOURS, daysLeft, hoursLeft, joinBlock, roomsOf, tick } from "@/lib/lobby";
import { acceptOffer, joinQueue, leaveQueue, leaveSeat, lockSeat, takeOverSeat, takeSeat } from "@/app/actions/lobby";
import Avatar from "@/components/Avatar";
import { isMaster } from "@/components/explore/WholeFlatCard";
import { FlatStrip } from "@/components/lobby/FlatStrip";
import { PhoneBack } from "@/components/lobby/PhoneBack";
import { Stepper } from "@/components/lobby/Stepper";
import { InviteButton } from "@/components/lobby/InviteButton";
import { LobbyChatBox } from "@/components/lobby/LobbyChatBox";
import { LobbyError } from "@/components/lobby/LobbyError";
import { CalIcon, CheckIcon, ClockIcon, DoorIcon, HomeIcon, LockIcon, PenIcon, PlusIcon, ShareIcon, ShieldIcon, UsersIcon } from "@/components/lobby/icons";

export const metadata = { robots: { index: false } };

const STEP = { open: 1, contract: 2, viewing: 3, leasing: 4, moved_in: 6, closed: 0 } as Record<string, number>;

// Lobby page (concept board 2b): seats with their locks and timers, the queue, the rules, the lobby chat.
export default async function LobbyPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ e?: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { e } = await searchParams;
  await tick(id);
  const t = await getTranslations("lobby");
  const user = await getUser();
  const lobby = await db.lobbyRoom.findUnique({
    where: { id },
    include: {
      flat: true,
      host: { select: { name: true } },
      seats: { orderBy: { number: "asc" }, include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      queue: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      answers: { where: { userId: user?.id ?? "" }, select: { doneAt: true } },
      topics: { select: { agreedAt: true } },
      messages: { orderBy: { createdAt: "asc" }, take: 200, include: { sender: { select: { id: true, name: true, avatarUrl: true } } } },
    },
  });
  if (!lobby) notFound();
  const flat = lobby.flat;
  const mine = lobby.seats.find((s) => s.userId && s.userId === user?.id) ?? null;
  const member = !!mine && (mine.state === "reserved" || mine.state === "locked");
  const inQueue = lobby.queue.findIndex((q) => q.userId === user?.id);
  const block = await joinBlock(user, lobby);
  const n = lobby.seats.length;
  const locked = lobby.seats.filter((s) => s.state === "locked").length;
  const allTaken = lobby.seats.every((s) => s.userId);
  const step = lobby.status === "open" ? (allTaken ? 1 : 0) : STEP[lobby.status] ?? 0;
  const rooms = roomsOf(flat);
  const twoRooms = rooms.filter((r) => r.seats > 1).length;
  const roomName = (r: number) => (r === 1 && rooms[0] && isMaster(rooms[0]) ? t("masterBedroom") : t("bedroomN", { n: r }));
  const reopens = lobby.seats.some((s) => !s.userId || s.leaveOn);
  const nf = (x: number) => x.toLocaleString(locale === "en" ? "en-US" : "zh-TW");
  const share = flat.rentMin != null ? nf(Math.round(flat.rentMin / n)) : "?";
  const area = areaName(flat.districtRaw, locale) ?? flat.city ?? "";
  const url = `${PUBLIC_URL}/${locale}/lobbies/${lobby.id}`;
  const ago = Math.floor((Date.now() - lobby.createdAt.getTime()) / 864e5);
  const steps = [t("stepSeats"), t("stepLock"), t("stepContract"), t("stepViewing"), t("stepLease"), t("stepMoveIn")];
  const H = (d: Date | null) => hoursLeft(d);
  const hidden = { locale, lobbyId: lobby.id };
  const Hidden = () => (<><input type="hidden" name="locale" value={hidden.locale} /><input type="hidden" name="lobbyId" value={hidden.lobbyId} /></>);

  const chips = (
    <div className="mt-2 flex flex-wrap gap-1.5">
      <span className="chip"><UsersIcon size={12} />{t(`g_${lobby.gender}`)}{lobby.genderLocked ? ` · ${t("postSays")}` : ""}</span>
      <span className="chip"><HomeIcon />{twoRooms ? t("seatsChip2", { n, k: twoRooms }) : t("seatsChip1")}</span>
      <span className="chip bg-teal-50 text-teal-800"><ShieldIcon />{t("eduRequired")}</span>
    </div>
  );

  const seatCard = (s: (typeof lobby.seats)[number], compact: boolean) => {
    if (!s.user) {
      return (
        <div key={s.id} className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-200 bg-stone-50 text-center ${compact ? "p-3.5" : "p-5"}`}>
          <span className={`flex items-center justify-center rounded-full bg-stone-100 text-stone-400 ${compact ? "h-10 w-10" : "h-[52px] w-[52px]"}`}><PlusIcon /></span>
          <div className="font-semibold text-stone-600">{t("seatOpen", { n: s.number })}</div>
          <div className="text-xs text-stone-500">{roomName(s.room)}</div>
          {lobby.status === "open" && <InviteButton url={url} label={t("inviteFriend")} copied={t("copied")} small />}
        </div>
      );
    }
    const you = s.userId === user?.id, host = s.userId === lobby.hostId;
    const chip =
      s.leaveOn ? <span className="chip bg-amber-50 text-amber-800"><DoorIcon size={12} />{t("leavingShort", { date: s.leaveOn.toLocaleDateString(locale === "en" ? "en-GB" : "zh-TW", { day: "numeric", month: "short" }) })}</span>
      : s.state === "locked" ? <span className="chip bg-teal-100 text-teal-800"><LockIcon />{t("locked")}</span>
      : s.state === "offered" ? <span className="chip bg-amber-50 text-amber-800"><ClockIcon />{compact ? t("hLeft", { h: H(s.deadline) }) : t("offeredLeft", { h: H(s.deadline) })}</span>
      : <span className="chip bg-amber-50 text-amber-800"><ClockIcon />{compact ? t("hLeft", { h: H(s.deadline) }) : t("reservedLeft", { h: H(s.deadline) })}</span>;
    return (
      <div key={s.id} className={`card flex flex-col items-center gap-1.5 text-center ${compact ? "p-3.5" : "p-5"} ${you ? "border-teal-700 ring-1 ring-teal-700" : ""}`}>
        <Avatar url={s.user.avatarUrl} name={s.user.name} size={compact ? 40 : 52} />
        <div className="font-semibold">
          {s.user.name} {(host || you) && <span className="text-xs font-medium text-teal-700">{host ? t("host") : t("you")}</span>}
        </div>
        <div className="text-xs text-stone-500">{roomName(s.room)}</div>
        {chip}
        <div className="inline-flex items-center gap-1 text-[11px] text-teal-700"><CheckIcon size={11} />{compact ? t("eduShort") : t("eduVerified")}</div>
      </div>
    );
  };

  const firstWaiting = lobby.seats.find((s) => (s.state === "reserved" || s.state === "offered") && s.userId !== user?.id);
  const progress = (
    <div className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-[15px]">{t("lockedOf", { k: locked, n })}</strong>
        {lobby.status === "open" && <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-amber-700"><ClockIcon size={14} />{t("closesIn", { d: daysLeft(lobby.expiresAt) })}</span>}
      </div>
      <div className="mt-2 flex gap-1">
        {lobby.seats.map((s) => (
          <span key={s.id} className={`h-2 flex-1 rounded-full ${s.state === "locked" ? "bg-teal-700" : s.userId ? "bg-[repeating-linear-gradient(45deg,#fde68a_0_6px,#fef3c7_6px_12px)]" : "bg-stone-200"}`} />
        ))}
      </div>
      <ul className="mt-2.5 flex list-disc flex-col gap-1 pl-[18px] text-xs text-stone-600">
        {firstWaiting?.user && (
          <li>
            <strong>{firstWaiting.state === "offered" ? t("offeredTo", { n: firstWaiting.number, name: firstWaiting.user.name }) : t("reservedBy", { n: firstWaiting.number, name: firstWaiting.user.name })}</strong>{" "}
            {firstWaiting.state === "offered" ? t("offeredText", { h: H(firstWaiting.deadline) }) : t("reservedText", { h: H(firstWaiting.deadline) })}
          </li>
        )}
        <li><strong>{t("staysOpen", { d: LOBBY_DAYS })}</strong> {t("staysOpenText")}</li>
      </ul>
    </div>
  );

  const queue = (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t("queueTitle", { n: lobby.queue.length })}</div>
        {(lobby.status === "open" || (lobby.status === "moved_in" && reopens)) && !mine && (
          inQueue >= 0 ? (
            <form action={leaveQueue}><Hidden /><button className="btn min-h-9 px-3 py-1.5 text-sm">{t("leaveQueue")}</button></form>
          ) : (
            <form action={joinQueue}><Hidden /><button className="btn min-h-9 px-3 py-1.5 text-sm">{lobby.status === "moved_in" ? t("applySeat") : t("joinQueue")}</button></form>
          )
        )}
      </div>
      {lobby.queue.length > 0 && (
        <div className="mt-2.5 flex flex-col gap-2 text-sm">
          {lobby.queue.map((q, i) => (
            <div key={q.userId} className="flex items-center gap-2.5">
              <span className="w-[18px] font-semibold text-stone-500">{i + 1}</span>
              <Avatar url={q.user.avatarUrl} name={q.user.name} size={28} />
              <span className="flex-1">{q.user.name}{q.userId === user?.id ? ` (${t("you")})` : ""}</span>
              {i === 0 && <span className="chip bg-teal-50 text-teal-800">{t("next")}</span>}
            </div>
          ))}
        </div>
      )}
      <p className="mt-2.5 text-xs text-stone-500">{t("queueText", { h: OFFER_HOURS })}</p>
    </div>
  );

  const openSeat = lobby.seats.find((s) => s.state === "open");
  const answeredAll = !!lobby.answers[0]?.doneAt;
  const applying = lobby.status === "moved_in" && !mine ? lobby.queue.find((q) => q.userId === user?.id) ?? null : null;
  const stayingIds = lobby.seats.filter((s) => s.userId && !s.leaveOn).map((s) => s.userId!);
  const applyAnswered = answeredAll;
  const applyAccepted = !!applying && stayingIds.every((u) => applying.accepts.includes(u));
  const agreedTopics = lobby.topics.filter((x) => x.agreedAt).length;
  const signed = lobby.seats.filter((s) => s.signedAt).length;
  const yourSeat =
    lobby.status === "closed" ? (
      <div className="card p-4 text-sm"><strong>{t("closedTitle")}</strong> <span className="text-stone-600">{t(`closed_${lobby.closedReason ?? "expired"}`)}</span></div>
    ) : mine?.state === "locked" && lobby.status !== "open" ? (
      <div className="card border-teal-200 bg-teal-50 p-4">
        <div className="flex items-start gap-2.5"><span className="flex-none text-teal-700">{lobby.status === "contract" ? <PenIcon size={22} /> : lobby.status === "moved_in" ? <HomeIcon size={22} /> : <CalIcon size={22} />}</span><div>
          <div className="font-semibold">{t(`stage_${lobby.status}`)}</div>
          <p className="mt-0.5 text-[13px] text-teal-900">
            {lobby.status === "contract" ? t("contractText", { k: agreedTopics, n: lobby.topics.length, s: signed, m: n }) : t(`stageText_${lobby.status}`)}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Link href={`/lobbies/${lobby.id}/${lobby.status === "contract" ? "contract" : lobby.status === "moved_in" ? "home" : "viewing"}`} className="btn-primary min-h-11 gap-1.5">{t(`stageOpen_${lobby.status}`)}</Link>
            {lobby.status === "contract" && (
              <form action={leaveSeat} className="flex flex-wrap items-center gap-2"><Hidden /><button className="btn min-h-11 bg-white">{t("unlock")}</button><span className="text-xs text-teal-900">{t("unlockContract")}</span></form>
            )}
          </div>
        </div></div>
      </div>
    ) : applying ? (
      <div className="card border-teal-200 p-4">
        <div className="font-semibold">{t("applyTitle")}</div>
        <ol className="mt-1.5 flex list-decimal flex-col gap-1 pl-[18px] text-[13px] text-stone-700">
          <li className={applyAnswered ? "text-teal-700" : ""}>{t("apply1")} {!applyAnswered && <Link href={`/lobbies/${lobby.id}/questions`} className="font-semibold text-teal-700">{t("answerButton")} ›</Link>}</li>
          <li className={applyAccepted ? "text-teal-700" : ""}>{t("apply2", { k: applying.accepts.filter((u) => stayingIds.includes(u)).length, n: stayingIds.length })}</li>
          <li>{t("apply3")} <Link href={`/lobbies/${lobby.id}/contract`} className="font-semibold text-teal-700">{t("readAgreement")} ›</Link></li>
        </ol>
        {applyAnswered && applyAccepted && (
          <form action={takeOverSeat} className="mt-2.5"><Hidden /><button className="btn-primary min-h-11 gap-1.5"><PenIcon size={16} />{t("signTakeSeat")}</button></form>
        )}
      </div>
    ) : mine?.state === "locked" ? (
      <div className="card border-teal-200 p-4">
        <div className="flex items-start gap-2.5"><span className="flex-none text-teal-700"><LockIcon size={22} /></span><div>
          <div className="font-semibold">{t("lockedTitle")}</div>
          <p className="mt-0.5 text-[13px] text-stone-600">{t("lockedText", { share })} <strong>{t("noMoney")}</strong>{t("noMoneyRest")}</p>
          {lobby.status === "open" && (
            <form action={leaveSeat} className="mt-2.5 flex flex-wrap items-center gap-2"><Hidden />
              <button className="btn min-h-9 px-3 py-1.5 text-sm">{t("unlock")}</button>
              <span className="text-xs text-stone-500">{t("unlockNote")}</span>
            </form>
          )}
        </div></div>
      </div>
    ) : mine?.state === "reserved" ? (
      <div className="card border-amber-200 p-4">
        <div className="flex items-start gap-2.5"><span className="flex-none text-amber-600"><ClockIcon size={22} /></span><div>
          <div className="font-semibold">{t("lockTitle", { h: H(mine.deadline) })}</div>
          {answeredAll ? (
            <p className="mt-0.5 text-[13px] text-stone-600">{t("lockText", { share })} <strong>{t("noMoney")}</strong>{t("noMoneyRest")}</p>
          ) : (
            <p className="mt-0.5 text-[13px] text-stone-600">{t("answerFirst")}</p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {answeredAll ? (
              <form action={lockSeat}><Hidden /><button className="btn-primary min-h-11 gap-1.5"><LockIcon size={16} />{t("lockButton")}</button></form>
            ) : (
              <Link href={`/lobbies/${lobby.id}/questions`} className="btn-primary min-h-11 gap-1.5"><PenIcon />{t("answerButton")}</Link>
            )}
            <form action={leaveSeat}><Hidden /><button className="btn min-h-11">{t("leave")}</button></form>
            {answeredAll && <Link href={`/lobbies/${lobby.id}/questions`} className="text-[13px] font-semibold text-teal-700">{t("editAnswers")}</Link>}
          </div>
        </div></div>
      </div>
    ) : mine?.state === "offered" ? (
      <div className="card border-teal-200 bg-teal-50 p-4">
        <div className="font-semibold">{t("offerTitle", { n: mine.number })}</div>
        <p className="mt-0.5 text-[13px] text-teal-900">{t("offerText", { h: H(mine.deadline) })}</p>
        <div className="mt-2.5 flex gap-2">
          <form action={acceptOffer}><Hidden /><button className="btn-primary min-h-11">{t("takeSeat", { n: mine.number })}</button></form>
          <form action={leaveSeat}><Hidden /><button className="btn min-h-11">{t("pass")}</button></form>
        </div>
      </div>
    ) : openSeat && lobby.status === "open" ? (
      <div className="card p-4">
        <div className="font-semibold">{t("seatFree", { n: openSeat.number })}</div>
        <p className="mt-0.5 text-[13px] text-stone-600">{t("seatFreeText", { h: SEAT_HOURS, share })}</p>
        <form action={takeSeat} className="mt-2.5"><Hidden /><button className="btn-primary min-h-11 gap-1.5"><UsersIcon />{t("takeSeat", { n: openSeat.number })}</button></form>
        {block && block !== "member" && block !== "login" && <p className="mt-2 text-xs text-amber-800">{t(`e_${block}`)}</p>}
      </div>
    ) : null;

  const nextSteps = (
    <div className="card p-4">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("nextTitle")}</div>
      <ol className="flex list-decimal flex-col gap-1.5 pl-[18px] text-[13px] text-stone-700">
        <li><strong>{t("next1a", { n })}</strong> {t("next1b", { h: SEAT_HOURS })}</li>
        <li><strong>{t("next2a")}</strong> {t("next2b")}</li>
        <li><strong>{t("next3a")}</strong> {t("next3b")}</li>
        <li><strong>{t("next4a")}</strong> {t("next4b")}</li>
        <li><strong>{t("next5a")}</strong> {t("next5b")}</li>
      </ol>
    </div>
  );

  const chat = member ? (
    <LobbyChatBox lobbyId={lobby.id} messages={lobby.messages} userId={user?.id} locale={locale} canWrite={lobby.status !== "closed"} />
  ) : (
    <div className="card p-4 text-[13px] text-stone-600"><div className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("chatTitle")}</div>{t("chatMembers")}</div>
  );

  return (
    <>
      <PhoneBack href="/explore?type=whole" title={t("phoneTitle", { area })} locale={locale} user={user} />
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-4 md:py-6">
        <div className="hidden items-center gap-2 text-[13px] text-stone-500 md:flex"><Link href="/explore?type=whole">{t("crumbExplore")}</Link> › {t("crumbLobby")}</div>
        <div className="mt-2 hidden items-start justify-between gap-4 md:flex">
          <div>
            <h1 className="text-[26px] font-bold">{t("title", { n: flat.bedrooms ?? n, area })}</h1>
            <p className="mt-0.5 text-sm text-stone-600">{t("startedBy", { name: lobby.host.name, d: ago })}</p>
            {chips}
          </div>
          <InviteButton url={url} label={t("inviteLink")} copied={t("copied")} icon={<ShareIcon />} />
        </div>
        {e && <LobbyError code={e} />}
        <div className="card p-3 md:hidden"><FlatStrip flat={flat} locale={locale} seats={n} compact />{chips}</div>
        <div className="card mt-3 p-3 md:mt-4 md:p-4"><Stepper current={step} labels={steps} /></div>
        <div className="mt-4 grid items-start gap-4 md:grid-cols-[2fr_1fr]">
          <div className="flex flex-col gap-3 md:gap-4">
            <div className="card hidden p-4 md:block"><FlatStrip flat={flat} locale={locale} seats={n} /></div>
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("seatsTitle")}</div>
              <div className={`grid gap-2 md:gap-3 ${n === 2 ? "grid-cols-2" : n === 4 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-3"}`}>
                {lobby.seats.map((s) => (
                  <div key={s.id} className="contents">
                    <div className="contents md:hidden">{seatCard(s, true)}</div>
                    <div className="hidden md:contents">{seatCard(s, false)}</div>
                  </div>
                ))}
              </div>
            </div>
            {progress}
            <div className="md:hidden">{queue}</div>
            {yourSeat}
            <div className="md:hidden">{chat}</div>
          </div>
          <div className="hidden flex-col gap-4 md:flex">
            {queue}
            {nextSteps}
            {chat}
          </div>
        </div>
      </main>
    </>
  );
}
