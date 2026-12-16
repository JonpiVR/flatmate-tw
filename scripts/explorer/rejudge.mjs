// Re-reads stored rooms with the current layout + judge rules, so old rooms get what new ones get.
// Runs by itself when the worker starts: only rooms read by older rules (judgeVersion < JUDGE_VERSION, or none) are
// read again, and each is stamped with the current version, so a restart doesn't redo everything.
//   node scripts/explorer/rejudge.mjs           shows what it would change
//   node scripts/explorer/rejudge.mjs --write   saves it
// Reads only our stored copy of each post (title + postText): no PTT request, no AI call.
//   layout – filled in only where it's missing (a layout the reader already found and checked is kept)
//   judge  – offer type and seats per bedroom, worked out again from the post (same rules as new rooms)
import { Prisma } from "@prisma/client";
import { findLayout, quoteHasCount } from "./layout.mjs";
import { judge, JUDGE_VERSION } from "./judge.mjs";

const LAYOUT = ["bedrooms", "livingRooms", "bathrooms"];
const BATCH = 200;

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
  const n = { rooms: 0, layout: 0, changed: 0, whole: 0 };
  let cursor;
  for (;;) {
    const rows = await db.externalListing.findMany({
      where: stale,
      orderBy: { id: "asc" },
      take: BATCH,
      ...(cursor && !write ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, title: true, kind: true, postText: true, bedrooms: true, livingRooms: true, bathrooms: true, evidence: true, unknown: true, offerType: true, seatsTotal: true },
    });
    if (!rows.length) break;
    for (const r of rows) {
      n.rooms++;
      const found = missingLayout(r);
      const lay = found?.fields ?? {};
      const j = judge({ ...r, bedrooms: lay.bedrooms ?? r.bedrooms }, r.postText);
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
            evidence: { ...(r.evidence ?? {}), ...Object.fromEntries(keys.map((k) => [k, found.words])) },
            unknown: r.unknown.filter((u) => !keys.includes(u)),
          }),
          ...j,
          roomSeats: j.roomSeats ?? Prisma.DbNull,
          judgeVersion: JUDGE_VERSION,
        },
      });
    }
    cursor = rows[rows.length - 1].id;
  }
  log(`re-read ${n.rooms} rooms with rules v${JUDGE_VERSION}: ${n.layout} got a layout, ${n.changed} changed offer type or seats, ${n.whole} whole flats${write ? "" : " (dry run, add --write to save)"}`);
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
