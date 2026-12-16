// Re-reads stored rooms with the current layout + judge rules, so old rooms get what new ones get.
// Runs by itself when the worker starts: only rooms read by older rules (judgeVersion < JUDGE_VERSION, or none) are
// read again, and each is stamped with the current version, so a restart doesn't redo everything.
//   node scripts/explorer/rejudge.mjs           shows what it would change
//   node scripts/explorer/rejudge.mjs --write   saves it
// Reads only our stored copy of each post (title + postText): no PTT request.
//   agent  – with the AI key, a room without the reader agent's own call (aiOffer) gets one, once, and keeps it,
//            so a later rules change needs no AI again (dry runs never call the AI)
//   layout – filled in only where it's missing (a layout the reader already found and checked is kept)
//   judge  – offer type and seats per bedroom, worked out again (same rules as new rooms)
import { Prisma } from "@prisma/client";
import { findLayout, quoteHasCount } from "./layout.mjs";
import { judge, JUDGE_VERSION } from "./judge.mjs";
import { translate } from "./translate.mjs";
import { AI_ENABLED } from "./lib.mjs";

const LAYOUT = ["bedrooms", "livingRooms", "bathrooms"];
const BATCH = 200;
const AT_ONCE = 3; // agent calls at once, as in the worker

/** Missing layout fields that the post itself states (the count must stand right before 房 / 廳 / 衛), with their words. */
function missingLayout(r) {
  if (LAYOUT.every((k) => r[k] != null)) return null;
  const lay = findLayout(`${r.title}\n${r.postText}`);
  if (!lay) return null;
  const fields = Object.fromEntries(LAYOUT.filter((k) => r[k] == null && lay[k] != null && quoteHasCount(lay.evidence, lay[k], k)).map((k) => [k, lay[k]]));
  if ((fields.bedrooms ?? r.bedrooms) == null || !Object.keys(fields).length) return null; // no bedroom count: nothing worth saving
  return { fields, words: lay.evidence };
}

/** Re-reads every room whose rules version is older than JUDGE_VERSION. Returns counts. */
export async function rejudge(db, { write = true, log = console.log } = {}) {
  const stale = { OR: [{ judgeVersion: null }, { judgeVersion: { lt: JUDGE_VERSION } }] };
  const n = { rooms: 0, asked: 0, failed: 0, layout: 0, changed: 0, whole: 0 };
  let cursor;
  for (;;) {
    const rows = await db.externalListing.findMany({
      where: stale,
      orderBy: { id: "asc" },
      take: BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, title: true, kind: true, postText: true, bedrooms: true, livingRooms: true, bathrooms: true, evidence: true, unknown: true, offerType: true, seatsTotal: true, aiOffer: true },
    });
    if (!rows.length) break;
    // the agent's own call for rooms that never had one (only with the AI key, never in a dry run)
    const ask = write && AI_ENABLED ? rows.filter((r) => !r.aiOffer) : [];
    for (let i = 0; i < ask.length; i += AT_ONCE) {
      await Promise.all(ask.slice(i, i + AT_ONCE).map(async (r) => {
        const read = await translate({ title: r.title, postText: r.postText }).catch(() => null); // only its offer call is kept
        // answered without an offer: "can't tell" is an answer too. No answer at all: try again at the next start.
        const offer = read?.aiOffer ?? (read?.titleEn ? { offerType: null, bedrooms: null, quote: null } : null);
        if (offer) { r.aiOffer = offer; r.newAiOffer = true; n.asked++; } else r.askFailed = true;
      }));
    }
    for (const r of rows) {
      if (r.askFailed) { n.failed++; continue; } // left as it is, unstamped
      n.rooms++;
      const found = missingLayout(r);
      const lay = found?.fields ?? {};
      const j = judge({ ...r, bedrooms: lay.bedrooms ?? r.bedrooms }, r.postText);
      if (j.bedrooms != null) { lay.bedrooms = j.bedrooms; delete j.bedrooms; } // the agent's quote proved a count
      const changed = j.offerType !== r.offerType || j.seatsTotal !== r.seatsTotal;
      if (Object.keys(lay).length) n.layout++;
      if (changed) n.changed++;
      if (j.offerType === "whole_flat") n.whole++;
      if (Object.keys(lay).length || changed) {
        log(`  ${r.id}  ${Object.keys(lay).length ? `layout ${JSON.stringify(lay)}  ` : ""}${r.offerType ?? "?"} -> ${j.offerType ?? "?"}${j.seatsTotal ? `, ${j.seatsTotal} seats` : ""}`);
      }
      if (!write) continue;
      const keys = Object.keys(lay);
      await db.externalListing.update({
        where: { id: r.id },
        data: {
          ...lay,
          ...(keys.length && {
            evidence: { ...(r.evidence ?? {}), ...Object.fromEntries(keys.map((k) => [k, found?.words ?? j.offerQuote])) },
            unknown: r.unknown.filter((u) => !keys.includes(u)),
          }),
          ...j,
          roomSeats: j.roomSeats ?? Prisma.DbNull,
          ...(r.newAiOffer && { aiOffer: r.aiOffer }),
          judgeVersion: JUDGE_VERSION,
        },
      });
    }
    cursor = rows[rows.length - 1].id;
  }
  log(`re-read ${n.rooms} rooms with rules v${JUDGE_VERSION}: ${n.asked} asked the agent${n.failed ? ` (${n.failed} got no answer, retried next start)` : ""}, ${n.layout} got a layout, ${n.changed} changed offer type or seats, ${n.whole} whole flats${write ? "" : " (dry run, add --write to save)"}`);
  return n;
}

// CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  try { process.loadEnvFile?.(); } catch {}
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  await rejudge(db, { write: process.argv.includes("--write") });
  await db.$disconnect();
}
