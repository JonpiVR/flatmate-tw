// Explorer worker: the agents users send out. Runs next to the website (own container), one search at a time.
//   node scripts/explorer/worker.mjs          keeps running, picks up queued searches
//   node scripts/explorer/worker.mjs --once   handles what is queued, then exits (tests)
//
// The website only queues a SearchJob ("林口"). This worker:
//   navigator  – PTT board search for that area, skipping posts we already read (ledger)
//   fetcher    – reads each post (LLM with the AI key, PTT template rules without)
//   checker    – every value must be backed by the post's own words; bad answers go back once
//   translator – English title + summary (AI key only)
//   fuse       – same room already saved (>= 90% same text, facts agree)? keep one
// and saves each room as soon as it is checked, so the page fills while the user watches.
// Polite by design: one job at a time, 6–10 s between requests (lib.mjs), at most MAX_POSTS posts per search,
// and the same area is not searched again within 24 h (the website answers from what we saved).
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { Navigator } from "./navigator.mjs";
import { readPost, extract } from "./fetcher.mjs";
import { check } from "./checker.mjs";
import { translate } from "./translate.mjs";
import { findPhotos } from "./photos.mjs";
import { similarity, factsConflict } from "./fuse.mjs";
import { normalize, AI_ENABLED } from "./lib.mjs";
import { toRow } from "./save.mjs";

try { process.loadEnvFile?.(); } catch {}

const BOARDS = (process.env.EXPLORER_BOARDS ?? "Rent_tao").split(",");
const MAX_POSTS = Number(process.env.EXPLORER_MAX_POSTS ?? 8);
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
  console.log(`search "${job.area}": start (reader = ${AI_ENABLED ? "LLM" : "rules"})`);
  for (const board of BOARDS) {
    await progress(id, { step: "navigator" });
    for await (const entry of nav.posts(board, { search: job.area, maxPages: 2 })) {
      if (read >= MAX_POSTS) break;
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
      let listing = await extract(post);
      if (nav.seenHash(listing.textHash)) {
        nav.mark(entry.url, { status: "repost", textHash: listing.textHash });
        continue;
      }
      await progress(id, { step: "checker" });
      let result = check(listing, post);
      let status = "pass";
      if (!result.ok && listing.extractedBy === "llm") {
        listing = await extract(post, result.issues);
        result = check(listing, post);
        status = "pass_on_retry";
      }
      if (!result.ok) status = "flagged";
      listing.check = { status, issues: result.issues, warnings: result.warnings };
      listing.postText = post.text;
      nav.mark(entry.url, { status, textHash: listing.textHash, id: listing.id });
      console.log(`  checker: ${status}`);

      const dup = await duplicateOf(listing);
      if (dup) {
        const urls = [...new Set([...(Array.isArray(dup.duplicates) ? dup.duplicates : []), listing.source.url])];
        await db.externalListing.update({ where: { id: dup.id }, data: { duplicates: urls } });
        console.log("  fuse: same room already saved");
        continue;
      }
      if (AI_ENABLED) {
        await progress(id, { step: "translator" });
        await translate(listing);
      }
      await progress(id, { step: "photos" });
      await findPhotos(listing, post, join(OUT, "photos"));
      const data = toRow(listing);
      await db.externalListing.upsert({ where: { poolId: listing.id }, create: { poolId: listing.id, ...data }, update: data });
      if (status !== "flagged") saved++;
      await progress(id, { saved });
    }
  }
  await progress(id, { status: "done", step: null, read, saved, finishedAt: new Date() });
  console.log(`search "${job.area}": done, read ${read}, saved ${saved}`);
}

// A job left "running" by a crash or restart is marked failed so the area can be searched again.
await db.searchJob.updateMany({
  where: { status: "running", startedAt: { lt: new Date(Date.now() - 30 * 60e3) } },
  data: { status: "failed", error: "worker restarted", finishedAt: new Date() },
});

for (;;) {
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
