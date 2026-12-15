import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { ROUTINE_QUESTIONS, type RoutineAnswers } from "@/lib/options";
import { saveAnswers } from "@/app/actions/lobby";
import Avatar from "@/components/Avatar";
import { FlatStrip } from "@/components/lobby/FlatStrip";
import { PhoneBack } from "@/components/lobby/PhoneBack";
import { Stepper } from "@/components/lobby/Stepper";
import { EyeIcon } from "@/components/lobby/icons";

export const metadata = { robots: { index: false } };

// Private routine questions (concept board "Routine questions"). Only the conflict finder reads the answers.
export default async function Questions({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ page?: string; e?: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const page = sp.page === "2" ? 2 : 1;
  const t = await getTranslations("lobby");
  const to = await getTranslations("opt.rq");
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  const lobby = await db.lobbyRoom.findUnique({
    where: { id },
    include: { flat: true, seats: { where: { userId: { not: null } }, orderBy: { number: "asc" }, include: { user: { select: { id: true, name: true, avatarUrl: true } } } }, answers: true },
  });
  if (!lobby) notFound();
  const mine = lobby.seats.find((s) => s.userId === user.id && (s.state === "reserved" || s.state === "locked"));
  // after move-in, people applying for a reopened seat answer too (compared with the household)
  const applicant = !mine && lobby.status === "moved_in" && !!(await db.lobbyQueue.findUnique({ where: { lobbyId_userId: { lobbyId: id, userId: user.id } } }));
  if (!mine && !applicant) redirect(`/${locale}/lobbies/${id}`);
  const editable = lobby.status === "open" || applicant;
  const total = ROUTINE_QUESTIONS.length;
  const answersOf = (uid: string) => (lobby.answers.find((a) => a.userId === uid)?.answers ?? {}) as RoutineAnswers;
  const a = answersOf(user.id);
  const count = (x: RoutineAnswers) => ROUTINE_QUESTIONS.filter((q) => x[q.key]).length;
  const done = count(a);
  const qs = ROUTINE_QUESTIONS.filter((q) => q.page === page);
  const steps = [t("stepSeats"), t("stepLock"), t("stepContract"), t("stepViewing"), t("stepLease"), t("stepMoveIn")];
  const formId = "routine-form";

  const progress = (
    <div className="flex items-center gap-2.5">
      <div className="h-1.5 flex-1 rounded-full bg-stone-200"><div className="h-1.5 rounded-full bg-teal-700" style={{ width: `${(done / total) * 100}%` }} /></div>
      <span className="text-[13px] text-stone-600">{t("qProgress", { k: done, n: total })}</span>
    </div>
  );
  const privacy = (
    <div className="flex items-start gap-2.5 rounded-xl bg-stone-100 p-3 text-[13px] text-stone-700">
      <span className="flex-none text-teal-700"><EyeIcon size={18} /></span>
      <div><strong>{t("privacyStrong")}</strong> {t("privacyText")}</div>
    </div>
  );
  const others = (
    <div className="flex flex-wrap items-center gap-2 text-[13px] text-stone-600">
      {lobby.seats.filter((s) => s.userId !== user.id).map((s) => {
        const k = count(answersOf(s.userId!));
        return (
          <span key={s.id} className="flex items-center gap-2">
            <Avatar url={s.user!.avatarUrl} name={s.user!.name} size={24} />
            <span>{k >= total ? t("qFinished", { name: s.user!.name }) : t("qOf", { name: s.user!.name, k, n: total })}</span>
          </span>
        );
      })}
    </div>
  );
  const questions = (
    <div>
      {qs.map((q) => (
        <fieldset key={q.key} className="flex flex-col gap-2 border-t border-stone-100 py-3.5">
          <legend className="contents"><span className="text-[15px] font-semibold">{to(q.key)}</span></legend>
          {"hint" in q && q.hint && <div className="text-xs text-stone-500">{to(`${q.key}_hint`)}</div>}
          <div className="flex flex-wrap gap-2">
            {q.opts.map((o) => (
              <label key={o} className="flex min-h-10 cursor-pointer items-center rounded-full border border-stone-300 bg-white px-3.5 py-1.5 text-sm text-stone-700 has-[:checked]:border-teal-700 has-[:checked]:bg-teal-50 has-[:checked]:font-semibold has-[:checked]:text-teal-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-600 has-[:disabled]:cursor-not-allowed">
                <input type="radio" name={q.key} value={o} defaultChecked={a[q.key] === o} disabled={!editable} required className="sr-only" />
                {to(`${q.key}_${o}`)}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
  const backHref = page === 2 ? `/lobbies/${id}/questions?page=1` : `/lobbies/${id}`;
  const nextLabel = page === 1 ? t("qNextPage") : t("qDone");

  return (
    <>
      <PhoneBack href={`/lobbies/${id}`} title={t("stepContract")} locale={locale} user={user} />
      <main className="mx-auto max-w-6xl px-4 pb-40 pt-4 md:py-6">
        <div className="card hidden p-4 md:block"><Stepper current={2} labels={steps} /></div>
        {sp.e === "missing" && <p className="card mt-4 border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t("qMissing")}</p>}
        {!editable && <p className="card mt-4 bg-stone-50 p-3 text-sm text-stone-700">{t("qLocked")}</p>}
        <div className="mt-0 grid items-start gap-4 md:mt-4 md:grid-cols-[2fr_1fr]">
          <form id={formId} action={saveAnswers} className="md:rounded-2xl md:border md:border-stone-200 md:bg-white md:px-6 md:py-5">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="lobbyId" value={id} />
            <input type="hidden" name="page" value={page} />
            <h1 className="text-[22px] font-bold md:text-2xl">{t("qTitle")}</h1>
            <p className="mb-2.5 mt-0.5 text-sm text-stone-600 md:mb-3 md:mt-1"><span className="hidden md:inline">{t("qIntro", { n: total })}</span><span className="md:hidden">{t("qIntroShort", { n: total })}</span></p>
            {progress}
            <div className="mt-3 md:hidden">{privacy}</div>
            <div className="mt-1 md:mt-3">{questions}</div>
            <div className="mt-3 hidden justify-between md:flex">
              <Link href={backHref} className="btn">{t("qBack")}</Link>
              {editable && <button className="btn-primary">{nextLabel}</button>}
            </div>
            <div className="mt-2 md:hidden">{others}</div>
          </form>
          <div className="hidden flex-col gap-4 md:flex">
            <div className="card p-4"><FlatStrip flat={lobby.flat} locale={locale} seats={lobby.seats.length} compact /></div>
            {privacy}
            <div className="card p-4"><div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{t("qGroup")}</div>{others}</div>
          </div>
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-[calc(57px+env(safe-area-inset-bottom))] z-30 flex gap-2 border-t border-stone-200 bg-white px-4 py-2.5 md:hidden">
        <Link href={backHref} className="btn flex-1">{t("qBack")}</Link>
        {editable && <button form={formId} className="btn-primary flex-[2]">{page === 1 ? t("qNext") : t("qDone")}</button>}
      </div>
    </>
  );
}
