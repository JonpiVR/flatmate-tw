// Explorer worker: the agents users send out. Runs next to the website (own container), one search at a time.
//   node scripts/explorer/worker.mjs          keeps running, picks up queued searches
//   node scripts/explorer/worker.mjs --once   handles what is queued, then exits (tests)
//
// The website only queues a SearchJob ("林口"). This worker:
//   navigator  – PTT board search for that area, skipping posts we already read (ledger)
//   fetcher    – reads each post (LLM with the AI key, PTT template rules without)
//   checker    – reading loop (loop.mjs): every value backed by the post's own words, missed facts sent back,
//                a second reader double-checks; at most loop.MAX_CALLS model calls per post
//   translator – English title + summary (AI key only)
//   fuse       – same room already saved (>= 90% same text, facts agree)? keep one
// and saves each room as soon as it is checked, so the page fills while the user watches.
// Polite by design: one job at a time, 6–10 s between requests to a site (lib.mjs, also while EXPLORER_CONCURRENCY (3)
// posts are read by the AI at once), posts not worth a request are skipped from the index page (navigator.mjs),
// at most MAX_POSTS posts per search,
// and the same area is not searched again within 24 h (the website answers from what we saved).
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { Navigator } from "./navigator.mjs";
import { readPost } from "./fetcher.mjs";
import { readPostFully } from "./loop.mjs";
import { judge, JUDGE_VERSION } from "./judge.mjs";
import { rejudge } from "./rejudge.mjs";
import { translate } from "./translate.mjs";
import { findPhotos } from "./photos.mjs";
import { similarity, factsConflict } from "./fuse.mjs";
import { normalize, AI_ENABLED, hash, taskPool, serial } from "./lib.mjs";
import { toRow } from "./save.mjs";

try { process.loadEnvFile?.(); } catch {}

const BOARDS = (process.env.EXPLORER_BOARDS ?? "Rent_tao").split(",");
const MAX_POSTS = Number(process.env.EXPLORER_MAX_POSTS ?? 20); // posts fetched per search; one index page lists 20
const CONCURRENCY = Math.max(1, Number(process.env.EXPLORER_CONCURRENCY ?? 3)); // reading loops at once (PTT requests stay one by one)
const OUT = join(process.cwd(), "data", "explorer");
const db = new PrismaClient();
const nav = new Navigator(join(OUT, "ledger.json"));
const once = process.argv.includes("--once");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function progress(id, data) {
  await db.searchJob.update({ where: { id }, data });
}

/** Already saved under another URL? Then remember this URL on the saved room instead of adding a copy. */
async function duplicateOf(l) {
  const text = normalize(`${l.title}\n${l.postText}`);
  const near = await db.externalListing.findMany({
    where: { OR: [{ textHash: l.textHash }, ...(l.district ? [{ districtRaw: l.district }] : [])] },
    select: { id: true, title: true, postText: true, kind: true, rentMin: true, rentMax: true, districtRaw: true, duplicates: true },
    take: 200,
  });
  for (const r of near) {
    const same = similarity(text, normalize(`${r.title}\n${r.postText}`)) >= 0.9;
    if (same && !factsConflict(l, { ...r, district: r.districtRaw })) return r;
  }
  return null;
}

async function runJob(job) {
  const id = job.id;
  let read = 0, saved = 0;
  const pool = taskPool(CONCURRENCY); // AI reading loops running at once
  const oneAtATime = serial(); // duplicate check + save + progress
  console.log(`search "${job.area}": start (reader = ${AI_ENABLED ? "LLM" : "rules"}, ${CONCURRENCY} at once)`);

  // Fetching stays sequential and polite; each fetched post is handed to the pool and read while the next one is fetched.
  async function handle(post, url, h) {
    const tag = url.match(/M\.(\d+)/)?.[1] ?? url.slice(-12); // which post a log line belongs to, now that 3 run at once
    let listing;
    try {
      listing = await readPostFully(post, { log: (m) => console.log(`  [${tag}] ${m}`) });
    } catch (e) {
      nav.release(url, h); // not read after all: the text may be read again next time
      throw e;
    }
    const status = listing.check.status;
    listing.postText = post.text;
    nav.mark(url, { status, textHash: listing.textHash, id: listing.id });
    console.log(`  [${tag}] checker: ${status} – ${post.title}`);

    // a copy of a room we already have: no translating or photo fetching for it
    const merged = await oneAtATime(() => mergeIfDuplicate(listing));
    if (merged) return;
    if (AI_ENABLED) {
      await progress(id, { step: "translator" });
      await translate(listing); // also the agent's own call: whole flat or room, bedrooms, with the post's words
    }
    const j = judge(listing, post.text); // whole flat? seats per bedroom (agent's call if its words check out, else keywords)
    if (j.bedrooms != null) listing.evidence = { ...(listing.evidence ?? {}), bedrooms: j.offerQuote };
    Object.assign(listing, j);
    await progress(id, { step: "photos" });
    await findPhotos(listing, post, join(OUT, "photos"));
    // check again: another loop may have saved the same room meanwhile
    await oneAtATime(async () => {
      if (await mergeIfDuplicate(listing)) return;
      const data = { ...toRow(listing), judgeVersion: JUDGE_VERSION };
      await db.externalListing.upsert({ where: { poolId: listing.id }, create: { poolId: listing.id, ...data }, update: data });
      if (status !== "flagged") saved++;
      await progress(id, { saved });
    });
  }

  outer: for (const board of BOARDS) {
    await progress(id, { step: "navigator" });
    for await (const entry of nav.posts(board, { search: job.area, maxPages: 2 })) {
      if (read >= MAX_POSTS) break outer;
      if (pool.errors.some((e) => /blocked/.test(e.message))) break outer;
      read++;
      await progress(id, { step: "fetcher", read });
      console.log(`  fetcher: ${entry.title}`);
      let post;
      try {
        post = await readPost(entry.url);
      } catch (e) {
        if (/blocked/.test(e.message)) throw e;
        console.error(`  failed: ${e.message}`);
        continue;
      }
      // a repost of text we already read costs no AI call; claim the text now so a copy fetched meanwhile is skipped too
      const h = hash(post.text);
      if (nav.seenHash(h)) {
        nav.mark(entry.url, { status: "repost", textHash: h });
        continue;
      }
      nav.mark(entry.url, { status: "reading", textHash: h });
      await progress(id, { step: "checker" });
      await pool.add(() => handle(post, entry.url, h));
    }
  }
  await pool.drain();
  const blocked = pool.errors.find((e) => /blocked/.test(e.message));
  if (blocked) throw blocked;
  for (const e of pool.errors) console.error(`  a post failed: ${e.message}`);
  await progress(id, { status: "done", step: null, read, saved, finishedAt: new Date() });
  console.log(`search "${job.area}": done, read ${read}, saved ${saved}`);
}

/** Same room already saved under another URL? Then remember this URL on it and return true. */
async function mergeIfDuplicate(listing) {
  const dup = await duplicateOf(listing);
  if (!dup) return false;
  const urls = [...new Set([...(Array.isArray(dup.duplicates) ? dup.duplicates : []), listing.source.url])];
  await db.externalListing.update({ where: { id: dup.id }, data: { duplicates: urls } });
  console.log("  fuse: same room already saved");
  return true;
}

// A job left "running" by a crash or restart is marked failed so the area can be searched again.
await db.searchJob.updateMany({
  where: { status: "running", startedAt: { lt: new Date(Date.now() - 30 * 60e3) } },
  data: { status: "failed", error: "worker restarted", finishedAt: new Date() },
});

// Stored rooms read by older layout/judge rules are read again once (stored text only, no PTT, no AI).
// Retried until it works: at a deploy the website container may still be adding the column.
// With the AI key it asks the reader agent once per room that has no call of its own yet (stored text, still no PTT):
// that runs beside the searches instead of holding them up.
let rejudged = false, rejudging = null;
function rejudgeOnce() {
  rejudging ??= rejudge(db, { log: () => {} })
    .then((n) => {
      rejudged = true;
      if (n.rooms) console.log(`re-read ${n.rooms} stored rooms with rules v${JUDGE_VERSION}: ${n.asked} asked the agent${n.failed ? ` (${n.failed} no answer, next start)` : ""}, ${n.layout} got a layout, ${n.changed} changed, ${n.whole} whole flats`);
    })
    .catch((e) => console.error(`re-reading stored rooms failed, will retry: ${e.message.trim().split("\n").filter(Boolean).pop()}`))
    .finally(() => { rejudging = null; });
  return rejudging;
}

for (;;) {
  if (!rejudged && !rejudging) {
    const r = rejudgeOnce();
    if (once) await r; // tests: finish before exiting
  }
  const job = await db.searchJob.findFirst({ where: { status: "queued" }, orderBy: { createdAt: "asc" } });
  if (!job) {
    if (once) break;
    await sleep(5000);
    continue;
  }
  const claimed = await db.searchJob.updateMany({ where: { id: job.id, status: "queued" }, data: { status: "running", startedAt: new Date() } });
  if (claimed.count !== 1) continue;
  try {
    await runJob(job);
  } catch (e) {
    console.error(`search "${job.area}": failed – ${e.message}`);
    await progress(job.id, { status: "failed", step: null, error: e.message.slice(0, 300), finishedAt: new Date() });
    if (/blocked/.test(e.message)) await sleep(3600e3); // the site said no: stay away for an hour
  }
}
await db.$disconnect();
