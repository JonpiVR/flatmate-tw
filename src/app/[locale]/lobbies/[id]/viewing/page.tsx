import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { areaName } from "@/lib/zh-terms";
import { FINAL_HOURS, hoursLeft, tick } from "@/lib/lobby";
import { confirmSlot, leaveSeat, movedIn, proposeSlot, stillIn, voteSlot } from "@/app/actions/lobby";
import Avatar from "@/components/Avatar";
import { PhoneBack } from "@/components/lobby/PhoneBack";
import { Stepper } from "@/components/lobby/Stepper";
import { CopyButton } from "@/components/lobby/CopyButton";
import { CalIcon, CheckIcon, LockIcon, PenIcon, ShieldIcon } from "@/components/lobby/icons";

export const metadata = { robots: { index: false } };

const TZ = "Asia/Taipei";
const ZH_NUM = ["零", "一", "兩", "三", "四", "五", "六"];
const ZH_DAY = ["日", "一", "二", "三", "四", "五", "六"];

/** Parts of a date in Taiwan time. */
function tw(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { y: +p.year, m: +p.month, d: +p.day, dow, hm: `${p.hour === "24" ? "00" : p.hour}:${p.minute}` };
}

// Group viewing (concept board "Group viewing"), then the lease checklist (off Flatmate) and "we moved in".
export default async function Viewing({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ e?: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { e } = await searchParams;
  await tick(id);
  const t = await getTranslations("lobby");
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  const lobby = await db.lobbyRoom.findUnique({
    where: { id },
    include: {
      flat: true,
      host: { select: { name: true } },
      seats: { where: { userId: { not: null } }, orderBy: { number: "asc" }, include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      slots: { orderBy: { startsAt: "asc" } },
    },
  });
  if (!lobby) notFound();
  const me = lobby.seats.find((s) => s.userId === user.id && s.state === "locked");
  if (!me) redirect(`/${locale}/lobbies/${id}`);
  if (lobby.status === "moved_in") redirect(`/${locale}/lobbies/${id}/home`);
  if (!["viewing", "leasing"].includes(lobby.status)) redirect(`/${locale}/lobbies/${id}`);

  const n = lobby.seats.length;
  const isHost = lobby.hostId === user.id;
  const area = areaName(lobby.flat.districtRaw, locale) ?? lobby.flat.city ?? "";
  const best = lobby.viewingAt ? null : [...lobby.slots].sort((a, b) => b.votes.length - a.votes.length || +a.startsAt - +b.startsAt)[0];
  const target = lobby.viewingAt ?? best?.startsAt ?? null;
  const dayLabel = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "zh-TW", { timeZone: TZ, weekday: "short" });
  const dayNum = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "zh-TW", { timeZone: TZ, day: "numeric", month: locale === "en" ? undefined : "numeric" });
  const full = (d: Date) => d.toLocaleString(locale === "en" ? "en-GB" : "zh-TW", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  const end = (d: Date) => tw(new Date(d.getTime() + 30 * 60e3)).hm;
  const steps = [t("stepSeats"), t("stepLock"), t("stepContract"), t("stepViewing"), t("stepLease"), t("stepMoveIn")];
  const Hidden = ({ slot }: { slot?: string }) => (<><input type="hidden" name="locale" value={locale} /><input type="hidden" name="lobbyId" value={id} />{slot && <input type="hidden" name="slotId" value={slot} />}</>);

  // The message for the landlord, in Chinese, ready to send (with an English translation below).
  const k = lobby.flat.bedrooms ?? n;
  const p = target ? tw(target) : null;
  const zhMsg = p
    ? `您好，我們${ZH_NUM[n] ?? n}位想一起承租您的${ZH_NUM[k] ?? k}房整層，想約 ${p.m}/${p.d}（${ZH_DAY[p.dow]}）${p.hm} 看房，方便嗎？謝謝！`
    : `您好，我們${ZH_NUM[n] ?? n}位想一起承租您的${ZH_NUM[k] ?? k}房整層，想約時間看房，請問什麼時候方便呢？謝謝！`;
  const enMsg = target ? t("askEn", { n, k, when: full(target) }) : t("askEnNoTime", { n, k });

  const slots = (
    <div className="flex flex-col gap-2">
      {lobby.slots.map((s) => {
        const confirmed = lobby.viewingAt && +lobby.viewingAt === +s.startsAt;
        const top = confirmed || (!lobby.viewingAt && best?.id === s.id && s.votes.length > 0);
        const voters = lobby.seats.filter((x) => s.votes.includes(x.userId!));
        return (
          <div key={s.id} className={`flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2.5 ${top ? "border-teal-700 bg-teal-50" : "border-stone-200 bg-white"}`}>
            <div className="w-[52px] text-center"><div className="text-[11px] uppercase text-stone-500">{dayLabel(s.startsAt)}</div><div className="font-bold">{dayNum(s.startsAt)}</div></div>
            <div className="min-w-0 flex-1"><div className="font-semibold">{tw(s.startsAt).hm}–{end(s.startsAt)}</div><div className="text-xs text-stone-500">{t("canCome", { k: s.votes.length, n })}</div></div>
            <div className="flex gap-0.5">{voters.map((v) => <Avatar key={v.id} url={v.user!.avatarUrl} name={v.user!.name} size={22} />)}</div>
            {confirmed ? (
              <span className="chip bg-teal-700 text-white">{t("landlordConfirmed")}</span>
            ) : !lobby.viewingAt && (
              <div className="flex gap-1.5">
                <form action={voteSlot}><Hidden slot={s.id} /><button className="btn min-h-9 px-3 py-1.5 text-[13px]">{s.votes.includes(user.id) ? t("cantCome") : t("iCanCome")}</button></form>
                {isHost && <form action={confirmSlot}><Hidden slot={s.id} /><button className="btn-primary min-h-9 px-3 py-1.5 text-[13px]">{t("landlordYes")}</button></form>}
              </div>
            )}
          </div>
        );
      })}
      {!lobby.slots.length && <p className="text-sm text-stone-500">{t("noSlots")}</p>}
    </div>
  );
  const addSlot = !lobby.viewingAt && (
    <form action={proposeSlot} className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-stone-300 p-3">
      <Hidden />
      <label className="flex flex-col gap-1 text-xs text-stone-600">{t("slotDate")}<input type="date" name="date" required className="input min-h-10 py-1.5" /></label>
      <label className="flex flex-col gap-1 text-xs text-stone-600">{t("slotTime")}<input type="time" name="time" required step={1800} className="input min-h-10 py-1.5" /></label>
      <button className="btn min-h-10">{t("addSlot")}</button>
    </form>
  );
  const calendar = lobby.viewingAt && (
    <div className="flex items-center gap-2.5 rounded-xl bg-stone-100 px-3 py-2.5 text-[13px]">
      <CalIcon size={18} />
      <span className="flex-1"><strong>{full(lobby.viewingAt)}</strong> · {t("viewingWhere", { area })}</span>
      <a href={`/api/lobbies/${id}/viewing.ics`} className="font-semibold text-teal-700">{t("addCalendar")}</a>
    </div>
  );
  const ask = (
    <div className="card p-4">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("askTitle")}</div>
      <div lang="zh-TW" className="rounded-xl bg-stone-100 px-3 py-2.5 text-sm">{zhMsg}</div>
      <div className="mt-1.5 text-xs text-stone-500">“{enMsg}”</div>
      <div className="mt-2.5 flex gap-2">
        <CopyButton text={zhMsg} label={t("copy")} copied={t("copiedText")} />
        <a href={lobby.flat.sourceUrl} target="_blank" rel="noopener noreferrer" className="btn min-h-9 px-3 py-1.5 text-sm">{t("openPost")}</a>
      </div>
    </div>
  );
  const passed = !!lobby.viewingAt && lobby.viewingAt <= new Date();
  const finalLeft = lobby.viewingAt ? hoursLeft(new Date(lobby.viewingAt.getTime() + FINAL_HOURS * 3600e3)) : 0;
  const after = (
    <div className="card p-4">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("afterTitle")}</div>
      <div className="flex flex-col gap-2.5 text-sm">
        <div className="flex gap-2.5"><span className="flex-none text-teal-700"><LockIcon size={18} /></span><div>
          <strong>{t("after1a")}</strong> {t("after1b", { h: FINAL_HOURS })}
          {lobby.status === "viewing" && passed && (
            me.finalAt ? (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="chip bg-teal-100 text-teal-800"><CheckIcon size={12} />{t("youStillIn")}</span>
                <span className="text-xs text-stone-500">{t("waitingFor", { names: lobby.seats.filter((s) => !s.finalAt).map((s) => s.user!.name).join(t("listSep")), h: finalLeft })}</span>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                <form action={stillIn}><Hidden /><button className="btn-primary min-h-10 gap-1.5"><LockIcon size={16} />{t("stillInButton", { h: finalLeft })}</button></form>
                <form action={leaveSeat}><Hidden /><button className="btn min-h-10">{t("stepBack")}</button></form>
              </div>
            )
          )}
        </div></div>
        <div className="flex gap-2.5"><span className="flex-none text-teal-700"><PenIcon size={18} /></span><div>
          <strong>{t("after2a")}</strong> {t("after2b")}
          {lobby.status === "leasing" && (
            <div className="mt-2 rounded-xl border border-stone-200 p-3">
              <ul className="flex list-disc flex-col gap-1 pl-4 text-[13px] text-stone-700">
                <li>{t("check1")}</li><li>{t("check2")}</li><li>{t("check3")}</li><li>{t("check4")}</li>
              </ul>
              <form action={movedIn} className="mt-2.5 flex flex-wrap items-end gap-2">
                <Hidden />
                <label className="flex flex-col gap-1 text-xs text-stone-600">{t("moveInDate")}<input type="date" name="date" required className="input min-h-10 py-1.5" /></label>
                <button className="btn-primary min-h-10">{t("weMovedIn")}</button>
              </form>
            </div>
          )}
        </div></div>
        <div className="flex gap-2.5"><span className="flex-none text-red-700"><ShieldIcon size={18} /></span><div>
          <strong>{t("after3a")}</strong> {t("after3b")} <Link href="/safety" className="font-medium text-teal-700">{t("reportIt")}</Link>
        </div></div>
      </div>
    </div>
  );
  const pickTitle = t("pickTitle", { name: isHost ? t("you") : lobby.host.name });

  return (
    <>
      <PhoneBack href={`/lobbies/${id}`} title={t("viewingTitle")} locale={locale} user={user} />
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-4 md:py-6">
        <div className="card overflow-x-auto p-3 md:p-4"><Stepper current={lobby.status === "leasing" ? 4 : 3} labels={steps} /></div>
        {e && ["slot", "slots", "date"].includes(e) && <p className="card mt-4 border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t(`e_${e}`)}</p>}
        <h1 className="mt-4 hidden text-2xl font-bold md:block">{t("viewingTitle")}</h1>
        <p className="my-3 text-sm text-stone-600 md:mb-0 md:mt-0.5">{lobby.status === "leasing" ? t("leasingIntro", { n }) : t("viewingIntro", { n })}</p>
        <div className="grid items-start gap-3 md:mt-4 md:grid-cols-2 md:gap-4">
          <div className="flex flex-col gap-2.5 md:rounded-2xl md:border md:border-stone-200 md:bg-white md:p-4">
            <div className="hidden text-xs font-semibold uppercase tracking-wide text-stone-500 md:block">{pickTitle}</div>
            {slots}
            {addSlot}
            {calendar}
          </div>
          <div className="flex flex-col gap-3 md:gap-4">{ask}{after}</div>
        </div>
      </main>
    </>
  );
}
