import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { PUBLIC_URL } from "@/lib/config";
import { checkinDue, periodOf, rotaArea, tick } from "@/lib/lobby";
import { findTopics, type Member } from "@/lib/routines";
import type { RoutineAnswers } from "@/lib/options";
import { acceptApplicant, giveNotice, submitCheckin } from "@/app/actions/lobby";
import Avatar from "@/components/Avatar";
import { FlatStrip } from "@/components/lobby/FlatStrip";
import { PhoneBack } from "@/components/lobby/PhoneBack";
import { Stepper } from "@/components/lobby/Stepper";
import { InviteButton } from "@/components/lobby/InviteButton";
import { CheckIcon, ClockIcon, DoorIcon, SparkIcon } from "@/components/lobby/icons";

export const metadata = { robots: { index: false } };

// Your household (concept board "After move-in"): monthly check-in, members + rota, notice, the reopened seat.
export default async function Home({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ checkin?: string; confirm?: string; e?: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  await tick(id);
  const t = await getTranslations("lobby");
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  const lobby = await db.lobbyRoom.findUnique({
    where: { id },
    include: {
      flat: true,
      seats: { orderBy: { number: "asc" }, include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      queue: { orderBy: { createdAt: "asc" }, include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      topics: { select: { key: true, proposal: true } },
      answers: true,
      checkins: { where: { period: periodOf() } },
    },
  });
  if (!lobby) notFound();
  const me = lobby.seats.find((s) => s.userId === user.id);
  if (!me || lobby.status !== "moved_in") redirect(`/${locale}/lobbies/${id}`);

  const lang = locale === "en" ? "en-GB" : "zh-TW";
  const date = (d: Date) => d.toLocaleDateString(lang, { timeZone: "Asia/Taipei", weekday: locale === "en" ? "short" : undefined, day: "numeric", month: "short" });
  const members = lobby.seats.filter((s) => s.user);
  const staying = members.filter((s) => !s.leaveOn);
  const share = lobby.flat.rentMin != null ? Math.round(lobby.flat.rentMin / lobby.seats.length).toLocaleString(locale === "en" ? "en-US" : "zh-TW") : "?";
  const rota = lobby.topics.some((x) => (x.proposal as { key?: string }).key === "p_clean_rota");
  const steps = [t("stepSeats"), t("stepLock"), t("stepContract"), t("stepViewing"), t("stepLease"), t("stepMoveIn")];
  const Hidden = () => (<><input type="hidden" name="locale" value={locale} /><input type="hidden" name="lobbyId" value={id} /></>);
  const answersOf = (uid: string) => (lobby.answers.find((a) => a.userId === uid)?.answers ?? {}) as RoutineAnswers;
  const doneAnswers = (uid: string) => !!lobby.answers.find((a) => a.userId === uid)?.doneAt;

  // Monthly check-in
  const doneIds = lobby.checkins.map((c) => c.userId);
  const doneNames = members.filter((s) => doneIds.includes(s.userId!)).map((s) => (s.userId === user.id ? t("you") : s.user!.name));
  const todo = members.filter((s) => !doneIds.includes(s.userId!)).map((s) => (s.userId === user.id ? t("you") : s.user!.name));
  const iDid = doneIds.includes(user.id);
  const radio = (name: string, opts: string[]) => (
    <div className="flex flex-wrap gap-2">
      {opts.map((o) => (
        <label key={o} className="flex min-h-10 cursor-pointer items-center rounded-full border border-stone-300 bg-white px-3.5 py-1.5 text-sm has-[:checked]:border-teal-700 has-[:checked]:bg-teal-50 has-[:checked]:font-semibold has-[:checked]:text-teal-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-600">
          <input type="radio" name={name} value={o} required className="sr-only" />{t(`ci_${name}_${o}`)}
        </label>
      ))}
    </div>
  );
  const checkin = (
    <div className="card border-teal-200 bg-teal-50 p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-white text-teal-700"><SparkIcon size={22} /></span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{t("ciTitle")}</div>
          <div className="text-[13px] text-teal-900">
            {t("ciDue", { date: date(checkinDue()) })} · {doneNames.length ? t("ciDone", { names: doneNames.join(t("listSep")) }) + " · " : ""}{todo.length ? t("ciTodo", { names: todo.join(t("listSep")) }) + " " : ""}{t("ciPrivate")}
          </div>
          {sp.checkin && !iDid ? (
            <form action={submitCheckin} className="mt-3 flex flex-col gap-3 rounded-xl bg-white p-3">
              <Hidden />
              <fieldset className="flex flex-col gap-1.5"><legend className="mb-1.5 text-sm font-semibold">{t("ciQ1")}</legend>{radio("quiet", ["yes", "mostly", "no"])}</fieldset>
              <fieldset className="flex flex-col gap-1.5"><legend className="mb-1.5 text-sm font-semibold">{t("ciQ2")}</legend>{radio("rota", ["yes", "no"])}</fieldset>
              <label className="flex flex-col gap-1.5 text-sm font-semibold">{t("ciQ3")}<textarea name="change" maxLength={500} rows={2} className="input font-normal" placeholder={t("ciQ3Hint")} /></label>
              <button className="btn-primary self-start">{t("ciSend")}</button>
            </form>
          ) : (
            <>
              <div className="mt-2 flex flex-wrap gap-1.5"><span className="chip bg-white">{t("ciQ1")}</span><span className="chip bg-white">{t("ciQ2")}</span><span className="chip bg-white">{t("ciQ3")}</span></div>
              {iDid ? (
                <span className="chip mt-2.5 bg-teal-700 text-white"><CheckIcon size={12} />{t("ciYouDone")}</span>
              ) : (
                <Link href={`/lobbies/${id}/home?checkin=1`} className="btn-primary mt-2.5">{t("ciStart")}</Link>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  const house = (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t("yourFlat", { date: lobby.movedInAt ? date(lobby.movedInAt) : "" })}</div>
        <Link href={`/lobbies/${id}/contract`} className="text-[13px] font-medium text-teal-700">{t("houseAgreement")} ›</Link>
      </div>
      <div className="mt-2.5"><FlatStrip flat={lobby.flat} locale={locale} seats={lobby.seats.length} compact /></div>
      <div className="mt-3 flex flex-col gap-2 text-sm">
        {lobby.seats.map((s, i) => (
          <div key={s.id} className="flex items-center gap-2.5">
            {s.user ? <Avatar url={s.user.avatarUrl} name={s.user.name} size={28} /> : <span className="h-7 w-7 rounded-full border-2 border-dashed border-stone-300" />}
            <span className="flex-1">{s.user ? (s.userId === user.id ? t("memberYou", { name: s.user.name, n: s.room }) : t("member", { name: s.user.name, n: s.room })) : t("seatOpen", { n: s.number })}</span>
            {s.leaveOn ? (
              <span className="chip bg-amber-50 text-amber-800"><DoorIcon />{t("leavingOn", { date: date(s.leaveOn) })}</span>
            ) : s.user && rota ? (
              <span className="chip bg-stone-100">{i === 0 ? t("rotaThisWeek", { area: t(`area_${rotaArea(i)}`) }) : t("rota", { area: t(`area_${rotaArea(i)}`) })}</span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );

  // Seats that reopen (notice given) or are open (notice ran out); people in the queue apply for them
  const url = `${PUBLIC_URL}/${locale}/lobbies/${id}`;
  const reopening = lobby.seats.filter((s) => s.leaveOn || !s.userId);
  const membersOf = (extra: { uid: string; name: string }): Member[] => [
    ...staying.map((s) => ({ userId: s.userId!, name: s.user!.name, a: answersOf(s.userId!) })),
    { userId: extra.uid, name: extra.name, a: answersOf(extra.uid) },
  ];
  const reopen = reopening.map((s) => (
    <div key={s.id} className="card p-4">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{s.leaveOn ? t("reopensFrom", { n: s.number, date: date(s.leaveOn) }) : t("seatOpen", { n: s.number })}</div>
      <p className="text-sm text-stone-700">
        {s.leaveOn && s.noticeAt ? t("reopenText", { name: s.user!.name, date: date(s.noticeAt) }) : t("reopenTextOpen")} <strong>{t("sameAgreement")}</strong> {t("anyChange", { n: members.length })}
      </p>
      {s.leaveOn && (
        <div className="mt-2.5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900">
          <span className="mt-0.5 flex-none"><ClockIcon size={16} /></span>
          <div><strong>{t("keepsPaying", { name: s.user!.name, share })}</strong> {t("keepsPayingText", { n: s.number, date: date(s.leaveOn) })}</div>
        </div>
      )}
      {lobby.queue.map((q) => {
        const ready = doneAnswers(q.userId);
        const conflicts = ready ? findTopics(membersOf({ uid: q.userId, name: q.user.name })).filter((x) => x.conflict) : [];
        const total = ready ? findTopics(membersOf({ uid: q.userId, name: q.user.name })).filter((x) => x.key !== "leaving").length : 0;
        const accepted = staying.filter((m) => q.accepts.includes(m.userId!));
        return (
          <div key={q.userId} className="mt-2.5 flex flex-wrap items-center gap-2.5 rounded-xl border border-stone-200 px-3 py-2.5">
            <Avatar url={q.user.avatarUrl} name={q.user.name} size={32} />
            <div className="min-w-0 flex-1 text-[13px]">
              <strong>{q.user.name}</strong> {ready ? t("wantsSeat", { n: s.number, k: total - conflicts.length, m: total }) : t("stillAnswering", { n: s.number })}
              {conflicts.length > 0 && <div className="text-amber-700">{t("applicantConflicts", { k: conflicts.length, topics: conflicts.map((x) => t(`topic_${x.key}`)).join(t("listSep")) })}</div>}
              {accepted.length > 0 && <div className="text-teal-700">{t("acceptedBy", { names: accepted.map((m) => m.user!.name).join(t("listSep")), k: accepted.length, n: staying.length })}</div>}
            </div>
            {ready && !me.leaveOn && !q.accepts.includes(user.id) && (
              <form action={acceptApplicant}><Hidden /><input type="hidden" name="userId" value={q.userId} /><button className="btn min-h-9 px-3 py-1.5 text-sm">{t("acceptApplicant")}</button></form>
            )}
          </div>
        );
      })}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <InviteButton url={url} label={t("shareSeat")} copied={t("copied")} small />
        <span className="chip bg-teal-50 text-teal-800"><CheckIcon size={12} />{t("inAgentFinds")}</span>
      </div>
    </div>
  ));

  const leave = me.leaveOn ? (
    <div className="flex items-center gap-2.5 rounded-xl bg-stone-100 p-3 text-[13px]"><DoorIcon size={18} /><span>{t("youGaveNotice", { date: date(me.leaveOn) })}</span></div>
  ) : sp.confirm === "notice" ? (
    <form action={giveNotice} className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[13px] text-amber-900">
      <Hidden /><input type="hidden" name="confirm" value="yes" />
      <p>{t("noticeConfirm", { share })}</p>
      <div className="mt-2 flex gap-2"><button className="btn-primary min-h-9 px-3 py-1.5 text-sm">{t("noticeYes")}</button><Link href={`/lobbies/${id}/home`} className="btn min-h-9 px-3 py-1.5 text-sm">{t("cancel")}</Link></div>
    </form>
  ) : (
    <div className="flex items-center gap-2.5 rounded-xl bg-stone-100 p-3 text-[13px]">
      <DoorIcon size={18} /><span className="flex-1">{t("needToLeave")}</span>
      <Link href={`/lobbies/${id}/home?confirm=notice`} className="font-medium text-teal-700">{t("giveNotice")}</Link>
    </div>
  );

  return (
    <>
      <PhoneBack href={`/lobbies/${id}`} title={t("householdTitle")} locale={locale} user={user} />
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-4 md:py-6">
        <div className="card hidden p-4 md:block"><Stepper current={6} labels={steps} /></div>
        {sp.e === "missing" && <p className="card mt-4 border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t("qMissing")}</p>}
        <h1 className="text-[22px] font-bold md:mt-4 md:text-2xl">{t("householdTitle")}</h1>
        <div className="mt-3 grid items-start gap-3 md:mt-4 md:grid-cols-2 md:gap-4">
          <div className="flex flex-col gap-3 md:gap-4">{checkin}{house}</div>
          <div className="flex flex-col gap-3 md:gap-4">{reopen}{leave}</div>
        </div>
      </main>
    </>
  );
}
