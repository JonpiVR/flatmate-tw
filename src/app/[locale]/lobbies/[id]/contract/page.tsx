import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { AI_ENABLED } from "@/lib/ai";
import { acceptTopic, aiPropose, signContract } from "@/app/actions/lobby";
import type { Said } from "@/lib/routines";
import { PhoneBack } from "@/components/lobby/PhoneBack";
import { Stepper } from "@/components/lobby/Stepper";
import { LobbyChatBox } from "@/components/lobby/LobbyChatBox";
import { AlertIcon, CheckIcon, ClockIcon, PenIcon, SparkIcon } from "@/components/lobby/icons";

export const metadata = { robots: { index: false } };

type Text = { key: string; values?: Record<string, string | number> } | { en: string; zh: string };
type Tr = Awaited<ReturnType<typeof getTranslations<"lobby">>>;

// Team contract (concept board "Team contract"): conflicts from the private answers, AI-moderated chat, bilingual draft, signing.
export default async function Contract({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ e?: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { e } = await searchParams;
  const t = await getTranslations("lobby");
  const tEn = await getTranslations({ locale: "en", namespace: "lobby" });
  const tZh = await getTranslations({ locale: "zh-TW", namespace: "lobby" });
  const to = await getTranslations("opt.rq");
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  const lobby = await db.lobbyRoom.findUnique({
    where: { id },
    include: {
      seats: { where: { userId: { not: null } }, orderBy: { number: "asc" }, include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      topics: { orderBy: { order: "asc" } },
      messages: { orderBy: { createdAt: "asc" }, take: 200, include: { sender: { select: { name: true, avatarUrl: true } } } },
    },
  });
  if (!lobby) notFound();
  const seated = lobby.seats.find((s) => s.userId === user.id && s.state === "locked");
  // after move-in, people applying for a reopened seat may read the agreement they'd sign
  const applicant = !seated && lobby.status === "moved_in" && !!(await db.lobbyQueue.findUnique({ where: { lobbyId_userId: { lobbyId: id, userId: user.id } } }));
  if ((!seated && !applicant) || !["contract", "viewing", "leasing", "moved_in"].includes(lobby.status) || !lobby.topics.length) redirect(`/${locale}/lobbies/${id}`);
  const me = seated ?? { signedAt: null as Date | null };

  const n = lobby.seats.length;
  const open = lobby.topics.filter((x) => !x.agreedAt);
  const conflicts = lobby.topics.filter((x) => x.conflict);
  const listed = [...lobby.topics.filter((x) => !x.agreedAt), ...lobby.topics.filter((x) => x.agreedAt && x.key !== "leaving")];
  const signing = lobby.status === "contract";
  const text = (tr: Tr, m: Text | null, lang: "en" | "zh") => (!m ? "" : "en" in m ? m[lang] : tr(`c_${m.key}`, m.values ?? {}));
  const mine = (m: Text | null) => text(t, m, locale === "en" ? "en" : "zh");
  const said = (d: Said) => {
    const a = to(`${d.q}_${d.a}`);
    return d.q === "quietFrom" ? t("d_quietFrom", { name: d.name, a }) : d.q === "homeBy" ? t("d_homeBy", { name: d.name, a }) : d.q === "overnight" ? t("d_overnight", { name: d.name, a }) : t("d_said", { name: d.name, a });
  };
  const steps = [t("stepSeats"), t("stepLock"), t("stepContract"), t("stepViewing"), t("stepLease"), t("stepMoveIn")];
  const Hidden = ({ topic }: { topic?: string }) => (<><input type="hidden" name="locale" value={locale} /><input type="hidden" name="lobbyId" value={id} />{topic && <input type="hidden" name="topicId" value={topic} />}</>);

  const card = (x: (typeof lobby.topics)[number]) => {
    const agreed = !!x.agreedAt;
    const detail = x.detail ? (x.detail as Said[]).map(said).join(" · ") : t(`d_ok_${x.key}`, { n });
    return (
      <div key={x.id} className={`rounded-[14px] border px-3.5 py-3 ${agreed ? "border-stone-200 bg-white" : "border-amber-300 bg-amber-50"}`}>
        <div className="flex items-center justify-between gap-2">
          <strong className="text-sm">{t(`topic_${x.key}`)}</strong>
          {agreed ? <span className="chip bg-white text-teal-800"><CheckIcon size={12} />{t("agreed")}</span> : <span className="chip bg-white text-amber-800"><AlertIcon />{t("toAgree")}</span>}
        </div>
        <div className="mt-1 text-[13px] text-stone-700">{detail}</div>
        {x.conflict && (
          <div className="mt-2 rounded-[10px] border border-stone-200 bg-white px-2.5 py-2 text-[13px]">
            <span className="font-semibold text-teal-700">{t("aiSuggests")}</span> {mine(x.proposal as Text)}
          </div>
        )}
        {!agreed && signing && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {lobby.seats.map((s) =>
              x.accepts.includes(s.userId!) ? (
                <span key={s.id} className="chip bg-teal-700 text-white">{t("accepted", { name: s.user!.name })}</span>
              ) : (
                <span key={s.id} className="chip border border-stone-300 bg-white text-stone-700">{t("acceptQ", { name: s.user!.name })}</span>
              ),
            )}
            <span className="ml-auto flex gap-1.5">
              {AI_ENABLED && (
                <form action={aiPropose}><Hidden topic={x.id} /><button className="btn min-h-9 gap-1 px-3 py-1.5 text-[13px]"><SparkIcon />{t("aiAnother")}</button></form>
              )}
              {!x.accepts.includes(user.id) && (
                <form action={acceptTopic}><Hidden topic={x.id} /><button className="btn-primary min-h-9 px-3 py-1.5 text-[13px]">{t("accept")}</button></form>
              )}
            </span>
          </div>
        )}
      </div>
    );
  };

  const clauses = (stack: boolean) =>
    lobby.topics.map((x, i) => (
      <div key={x.id} className="border-t border-stone-100 py-2.5">
        <div className="flex items-center gap-2 text-[13px] font-semibold">
          {i + 1} · {tZh(`topic_${x.key}`)} {tEn(`topic_${x.key}`)}
          {!x.agreedAt && <span className="chip bg-amber-50 text-amber-800">{t("toAgree")}</span>}
        </div>
        <div className={`grid gap-3 text-[13px] ${stack ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}>
          <div lang="zh-TW">{text(tZh, x.proposal as Text, "zh")}</div>
          <div lang="en" className="text-stone-500">{text(tEn, x.proposal as Text, "en")}</div>
        </div>
        {x.cons && (
          <div className="mt-1.5 rounded-lg bg-red-50 px-2 py-1.5 text-xs text-red-800"><strong>{t("ifBroken")}</strong> {mine(x.cons as Text)}</div>
        )}
      </div>
    ));

  const signs = (
    <div className="flex flex-wrap items-center gap-2">
      {lobby.seats.map((s) => {
        if (s.signedAt) return <span key={s.id} className="chip bg-teal-100 text-teal-800"><CheckIcon size={12} />{t("signedBy", { name: s.user!.name })}</span>;
        const left = open.filter((x) => !x.accepts.includes(s.userId!));
        return left.length ? (
          <span key={s.id} className="chip bg-amber-50 text-amber-800"><ClockIcon />{t("openFor", { name: s.user!.name, topics: left.map((x) => t(`topic_${x.key}`)).join(t("listSep")) })}</span>
        ) : (
          <span key={s.id} className="chip bg-teal-100 text-teal-800"><CheckIcon size={12} />{t("agreedAll", { name: s.user!.name })}</span>
        );
      })}
      <span className="ml-auto">
        {!signing ? null : me.signedAt ? (
          <span className="chip bg-teal-700 text-white"><PenIcon />{t("youSigned")}</span>
        ) : open.length ? (
          <button type="button" disabled className="btn-primary cursor-not-allowed gap-1.5 bg-stone-300 text-stone-600 hover:bg-stone-300"><PenIcon />{t("signAfter", { k: open.length })}</button>
        ) : (
          <form action={signContract}><Hidden /><button className="btn-primary gap-1.5"><PenIcon />{t("sign")}</button></form>
        )}
      </span>
    </div>
  );
  const social = <p className="mt-2 text-xs text-stone-500">{t("social", { n })}</p>;
  const chat = applicant ? null : (
    <LobbyChatBox lobbyId={id} messages={lobby.messages} userId={user.id} locale={locale} canWrite title={t("chatModerated")} />
  );

  return (
    <>
      <PhoneBack href={`/lobbies/${id}`} title={t("stepContract")} locale={locale} user={user} />
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-4 md:py-6">
        <div className="card hidden p-4 md:block"><Stepper current={signing ? 2 : 3} labels={steps} /></div>
        {e && ["ai", "aiLimit"].includes(e) && <p className="card mt-4 border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t(`e_${e}`)}</p>}
        {!signing && (
          <div className="card mt-4 border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
            <strong>{t("allSignedTitle")}</strong> {t("allSignedText")} <Link href={`/lobbies/${id}/${lobby.status === "moved_in" ? "home" : "viewing"}`} className="font-semibold text-teal-700">{t(lobby.status === "moved_in" ? "stageOpen_moved_in" : "stageOpen_viewing")} ›</Link>
          </div>
        )}
        <h1 className="mt-4 hidden text-2xl font-bold md:block">{t("stepContract")}</h1>
        <p className="mt-0.5 hidden text-sm text-stone-600 md:block">{open.length ? t("cIntro", { n, k: open.length }) : conflicts.length ? t("cIntroAgreed", { n }) : t("cIntroNone", { n })}</p>

        <nav className="flex overflow-hidden rounded-xl border border-stone-300 bg-white text-sm md:hidden">
          <a href="#conflicts" className="flex-1 bg-teal-700 p-2.5 text-center font-semibold text-white">{t("tabConflicts", { k: open.length })}</a>
          <a href="#chat" className="flex-1 border-l border-stone-300 p-2.5 text-center">{t("tabChat")}</a>
          <a href="#contract" className="flex-1 border-l border-stone-300 p-2.5 text-center">{t("tabContract")}</a>
        </nav>
        <p className="my-3 text-sm text-stone-600 md:hidden">{open.length ? t("cIntroPhone", { k: open.length }) : t("cIntroAgreed", { n })}</p>

        <div className="grid items-start gap-4 md:mt-4 md:grid-cols-2">
          <div id="conflicts" className="flex scroll-mt-16 flex-col gap-2.5">
            <div className="hidden text-xs font-semibold uppercase tracking-wide text-stone-500 md:block">{t("conflictsFound")}</div>
            {listed.map(card)}
          </div>
          <div id="chat" className="scroll-mt-16">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500 md:hidden">{t("liveChat")}</div>
            {chat}
          </div>
        </div>

        <div id="contract" className="mt-4 scroll-mt-16">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500 md:hidden">{t("preview")}</div>
          <div className="card px-3.5 py-3 md:px-6 md:py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t("draft")}</div>
              <span className="chip bg-teal-50 text-teal-800"><SparkIcon />{t("draftedBy")}</span>
            </div>
            <div className="mt-2">{clauses(false)}</div>
            <div className="mt-3">{signs}</div>
            {social}
          </div>
        </div>
      </main>
    </>
  );
}
