import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { districtMedians } from "@/lib/listings";
import { districtName } from "@/lib/districts";
import { adminListing, adminUser, handleReport, adminRisk } from "@/app/actions/admin";
import { readFile } from "node:fs/promises";

type DeployStatus = { state: string; commit: string; deployed: string; message: string; at: string };
async function deployStatus(): Promise<DeployStatus | null> {
  try {
    return JSON.parse(await readFile("/data/status/deploy.json", "utf8"));
  } catch {
    return null;
  }
}

export const metadata = { robots: { index: false } };

async function targetInfo(type: string, id: string) {
  if (type === "listing") {
    const l = await db.listing.findUnique({ where: { id }, include: { owner: { select: { id: true, name: true } } } });
    return l ? { href: `/listings/${l.id}`, text: `${l.title} (${l.status})`, user: l.owner } : null;
  }
  if (type === "user") {
    const u = await db.user.findUnique({ where: { id }, select: { id: true, name: true, bannedAt: true } });
    return u ? { href: `/users/${u.id}`, text: `${u.name}${u.bannedAt ? " (banned)" : ""}`, user: u } : null;
  }
  const m = await db.message.findUnique({ where: { id }, include: { sender: { select: { id: true, name: true } } } });
  return m ? { href: null, text: `“${m.body.slice(0, 200)}”`, user: m.sender } : null;
}

export default async function Admin({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale);
  const t = await getTranslations("admin");
  const ta = await getTranslations("safetyQueue");
  const o = await getTranslations("opt");
  const reasonText = (r: string) => {
    const [key, ...rest] = r.split(": ");
    const known = ["scam", "fake", "offensive", "discrimination", "spam", "other"].includes(key);
    return known ? `${o(`report.${key}`)}${rest.length ? ` – ${rest.join(": ")}` : ""}` : r;
  };
  const [users, active, filled, convs, openReports] = await Promise.all([
    db.user.count(),
    db.listing.count({ where: { status: "active" } }),
    db.listing.count({ where: { status: "filled" } }),
    db.conversation.count(),
    db.report.findMany({ where: { status: "open" }, orderBy: { createdAt: "asc" }, include: { reporter: { select: { id: true, name: true } } } }),
  ]);
  const reports = await Promise.all(openReports.map(async (r) => ({ r, target: await targetInfo(r.targetType, r.targetId) })));
  const medians = await districtMedians();
  const actives = await db.listing.findMany({ where: { status: "active", demo: false }, include: { owner: { select: { id: true, name: true, createdAt: true } } } });
  const suspicious = actives.filter((l) => {
    const m = medians[l.district];
    const cheap = m && l.rent < m * 0.5;
    const newAcc = Date.now() - l.owner.createdAt.getTime() < 2 * 864e5;
    return cheap || newAcc;
  });
  // automatic scam / fake-profile check (rules + AI): everything that is not low risk waits for a human decision
  const riskyListings = await db.listing.findMany({
    where: { riskLevel: { in: ["high", "medium"] }, status: { not: "removed" } },
    include: { owner: { select: { id: true, name: true } } },
    orderBy: [{ riskScore: "desc" }],
    take: 50,
  });
  const riskyUsers = await db.user.findMany({
    where: { riskLevel: { in: ["high", "medium"] }, bannedAt: null },
    select: { id: true, name: true, riskLevel: true, riskReasons: true },
    take: 50,
  });
  type Reasons = { summary?: string | null; flags?: { title: string; evidence?: string }[] } | null;
  const banned = await db.user.findMany({ where: { bannedAt: { not: null } }, select: { id: true, name: true, email: true, bannedAt: true } });
  const removed = await db.listing.findMany({ where: { status: "removed" }, select: { id: true, title: true }, take: 50, orderBy: { updatedAt: "desc" } });

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <DeployBox s={await deployStatus()} running={process.env.GIT_COMMIT ?? "dev"} label={t("deploy")} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          [t("users"), users],
          [t("activeListings"), active],
          [t("filled"), filled],
          [t("conversations"), convs],
          [t("openReports"), openReports.length],
        ].map(([k, v]) => (
          <div key={String(k)} className="card p-4">
            <div className="text-2xl font-bold">{v}</div>
            <div className="text-xs text-stone-500">{k}</div>
          </div>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("reports")}</h2>
        {reports.length === 0 && <p className="text-sm text-stone-500">{t("noReports")}</p>}
        <div className="flex flex-col gap-3">
          {reports.map(({ r, target }) => (
            <div key={r.id} className="card p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="chip bg-red-50 text-red-700">{r.targetType}</span>
                <span className="text-stone-500">
                  {new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Taipei" }).format(r.createdAt)} · {t("by")}{" "}
                  <Link href={`/users/${r.reporter.id}`} className="underline">{r.reporter.name}</Link>
                </span>
              </div>
              <p className="mt-2 font-medium">{reasonText(r.reason)}</p>
              <p className="mt-1 text-sm">
                {target ? (target.href ? <Link href={target.href} className="text-teal-700 underline">{target.text}</Link> : target.text) : t("targetGone")}
                {target?.user && <> · <Link href={`/users/${target.user.id}`} className="underline">{target.user.name}</Link></>}
              </p>
              <form action={handleReport} className="mt-3 flex flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={r.id} />
                <input name="note" placeholder={t("note")} className="input max-w-xs py-1.5 text-sm" />
                <button name="action" value="dismiss" className="btn px-3 py-1.5 text-sm">{t("dismiss")}</button>
                {r.targetType !== "user" && <button name="action" value="remove" className="btn-danger px-3 py-1.5 text-sm">{t("removeContent")}</button>}
                <button name="action" value="ban" className="btn-danger px-3 py-1.5 text-sm">{t("banUser")}</button>
              </form>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">🛡️ {ta("queueTitle")}</h2>
        <p className="hint mb-3">{ta("queueHint")}</p>
        {riskyListings.length + riskyUsers.length === 0 && <p className="text-sm text-stone-500">{t("none")}</p>}
        <ul className="flex flex-col gap-2">
          {riskyListings.map((l) => {
            const r = l.riskReasons as Reasons;
            return (
              <li key={l.id} className={`card flex flex-col gap-2 p-3 text-sm ring-1 ${l.riskLevel === "high" ? "ring-red-200" : "ring-amber-200"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`chip font-semibold ${l.riskLevel === "high" ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}>{l.riskLevel === "high" ? "⛔" : "⚠️"} {l.riskScore}</span>
                  <span className="chip">🏠 {ta("listing")}</span>
                  <Link href={`/listings/${l.id}`} className="flex-1 font-medium text-teal-700 underline">{l.title}</Link>
                  <span className="text-stone-500">{l.owner.name} · {l.status}</span>
                </div>
                {r?.summary && <p className="text-stone-700">{r.summary}</p>}
                {!!r?.flags?.length && <p className="text-stone-500">{r.flags.map((f) => f.title).join(" · ")}</p>}
                <form action={adminRisk} className="flex flex-wrap gap-2">
                  <input type="hidden" name="type" value="listing" />
                  <input type="hidden" name="id" value={l.id} />
                  <button name="action" value="approve" className="btn px-3 py-1 text-xs">✅ {ta("approve")}</button>
                  <button name="action" value="remove" className="btn-danger px-3 py-1 text-xs">{t("remove")}</button>
                  <button name="action" value="ban" className="btn-danger px-3 py-1 text-xs">{ta("banOwner")}</button>
                </form>
              </li>
            );
          })}
          {riskyUsers.map((u) => {
            const r = u.riskReasons as Reasons;
            return (
              <li key={u.id} className={`card flex flex-col gap-2 p-3 text-sm ring-1 ${u.riskLevel === "high" ? "ring-red-200" : "ring-amber-200"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`chip font-semibold ${u.riskLevel === "high" ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}>{u.riskLevel === "high" ? "⛔" : "⚠️"}</span>
                  <span className="chip">👤 {ta("profile")}</span>
                  <Link href={`/users/${u.id}`} className="flex-1 font-medium text-teal-700 underline">{u.name}</Link>
                  {u.riskLevel === "high" && <span className="text-red-700">{ta("frozen")}</span>}
                </div>
                {r?.summary && <p className="text-stone-700">{r.summary}</p>}
                {!!r?.flags?.length && <p className="text-stone-500">{r.flags.map((f) => f.title).join(" · ")}</p>}
                <form action={adminRisk} className="flex flex-wrap gap-2">
                  <input type="hidden" name="type" value="user" />
                  <input type="hidden" name="id" value={u.id} />
                  <button name="action" value="approve" className="btn px-3 py-1 text-xs">✅ {ta("approve")}</button>
                  <button name="action" value="ban" className="btn-danger px-3 py-1 text-xs">{ta("ban")}</button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">{t("suspicious")}</h2>
        <p className="hint mb-3">{t("suspiciousHint")}</p>
        {suspicious.length === 0 && <p className="text-sm text-stone-500">{t("none")}</p>}
        <ul className="flex flex-col gap-2">
          {suspicious.map((l) => (
            <li key={l.id} className="card flex flex-wrap items-center gap-3 p-3 text-sm">
              <Link href={`/listings/${l.id}`} className="flex-1 font-medium text-teal-700 underline">{l.title}</Link>
              <span>NT${l.rent.toLocaleString()} · {districtName(l.district, locale)}</span>
              {medians[l.district] && l.rent < medians[l.district] * 0.5 && <span className="chip bg-amber-50 text-amber-800">{t("cheap", { median: Math.round(medians[l.district]) })}</span>}
              {Date.now() - l.owner.createdAt.getTime() < 2 * 864e5 && <span className="chip">{t("newAccount")}</span>}
              <form action={adminListing}>
                <input type="hidden" name="id" value={l.id} />
                <button name="action" value="remove" className="btn-danger px-3 py-1 text-xs">{t("remove")}</button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="mb-3 text-lg font-semibold">{t("banned")}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {banned.map((u) => (
              <li key={u.id} className="card flex items-center justify-between p-3">
                <span>{u.name} <span className="text-stone-400">{u.email}</span></span>
                <form action={adminUser}>
                  <input type="hidden" name="id" value={u.id} />
                  <button name="action" value="unban" className="btn px-3 py-1 text-xs">{t("unban")}</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-lg font-semibold">{t("removed")}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {removed.map((l) => (
              <li key={l.id} className="card flex items-center justify-between p-3">
                <Link href={`/listings/${l.id}`} className="underline">{l.title}</Link>
                <form action={adminListing}>
                  <input type="hidden" name="id" value={l.id} />
                  <button name="action" value="restore" className="btn px-3 py-1 text-xs">{t("restore")}</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}

function DeployBox({ s, running, label }: { s: DeployStatus | null; running: string; label: string }) {
  const color = !s ? "bg-stone-100 text-stone-600" : s.state === "failed" ? "bg-red-50 text-red-800 ring-1 ring-red-200" : s.state === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900";
  return (
    <p className={`rounded-xl p-3 text-sm ${color}`}>
      <span className="font-semibold">{label}:</span> running <code>{running}</code>
      {s && (
        <>
          {" · "}last attempt <code>{s.commit}</code> → <span className="font-semibold">{s.state}</span>
          {s.message && <> ({s.message})</>} · {new Date(s.at).toLocaleString("en-GB", { timeZone: "Asia/Taipei" })}
        </>
      )}
    </p>
  );
}
