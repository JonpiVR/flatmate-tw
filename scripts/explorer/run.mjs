// Explorer team: navigator → fetcher → checker → fuse. Writes data/explorer/pool.json (gitignored).
//   node scripts/explorer/run.mjs --board Rent_tao --max 10 --pages 2 [--city 桃園,林口]
// With AI_API_KEY + AI_BASE_URL in .env the fetcher uses the LLM; otherwise it parses PTT's template.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { Navigator } from "./navigator.mjs";
import { readPost } from "./fetcher.mjs";
import { readPostFully } from "./loop.mjs";
import { judge } from "./judge.mjs";
import { findPhotos } from "./photos.mjs";
import { fuse } from "./fuse.mjs";
import { AI_ENABLED, hash, taskPool } from "./lib.mjs";

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const board = arg("board", "Rent_tao");
const max = Number(arg("max", 20));
const maxPages = Number(arg("pages", 2));
const CONCURRENCY = Math.max(1, Number(process.env.EXPLORER_CONCURRENCY ?? 3));
const cityFilter = arg("city", null)?.split(",") ?? null;
const OUT = join(process.cwd(), "data", "explorer");
mkdirSync(OUT, { recursive: true });
const poolPath = join(OUT, "pool.json");

// Once a day at most: users read our stored pool, they never trigger a fetch. --force overrides for testing.
const DAY = 24 * 3600e3;
const lastRunPath = join(OUT, "last-run.json");
const lastRun = existsSync(lastRunPath) ? JSON.parse(readFileSync(lastRunPath, "utf8")).at : null;
if (lastRun && Date.now() - new Date(lastRun).getTime() < DAY && !process.argv.includes("--force")) {
  console.log(`explorer: last run ${lastRun}, less than a day ago. Using the stored pool (data/explorer/pool.json). Use --force to run anyway.`);
  process.exit(0);
}
writeFileSync(lastRunPath, JSON.stringify({ at: new Date().toISOString(), board }));

const nav = new Navigator(join(OUT, "ledger.json"));
const old = existsSync(poolPath) ? JSON.parse(readFileSync(poolPath, "utf8")).listings : [];
const fresh = [];
const stats = { read: 0, passed: 0, passedOnRetry: 0, flagged: 0, repostsSkipped: 0 };
console.log(`explorer: board ${board}, up to ${max} posts, reader = ${AI_ENABLED ? "LLM" : "rules (no AI key)"}`);

const readers = taskPool(CONCURRENCY); // AI reading loops at once; PTT requests stay one by one (lib.mjs)
async function handle(post, url, h) {
  const tag = url.match(/M\.(\d+)/)?.[1] ?? url.slice(-12);
  let listing;
  try {
    listing = await readPostFully(post, { log: (m) => console.log(`  [${tag}] ${m}`) });
  } catch (e) {
    nav.release(url, h);
    throw e;
  }
  const status = listing.check.status;
  const result = listing.check;
  stats[{ pass: "passed", pass_on_retry: "passedOnRetry", flagged: "flagged" }[status]]++;
  listing.postText = post.text;
  Object.assign(listing, judge(listing, post.text)); // whole flat? seats per bedroom
  console.log(`  [${tag}] checker: ${status}${result.issues.length ? ` – ${result.issues.join("; ")}` : ""}`);
  await findPhotos(listing, post, join(OUT, "photos"));
  fresh.push(listing); // duplicates are merged once at the end (fuse)
  nav.mark(url, { status, textHash: listing.textHash, id: listing.id });
}

for await (const entry of nav.posts(board, { maxPages, cityFilter })) {
  if (stats.read >= max) break;
  if (readers.errors.some((e) => /blocked/.test(e.message))) break;
  stats.read++;
  console.log(`fetcher: ${entry.title}`);
  let post;
  try {
    post = await readPost(entry.url);
  } catch (e) {
    console.error(`  failed: ${e.message}`);
    if (/blocked/.test(e.message)) break;
    continue;
  }
  const h = hash(post.text);
  const firstSeen = nav.seenHash(h); // a repost costs no AI call
  if (firstSeen) {
    stats.repostsSkipped++;
    nav.mark(entry.url, { status: "repost", textHash: h });
    console.log(`  navigator: same text as ${firstSeen}, skipped`);
    continue;
  }
  nav.mark(entry.url, { status: "reading", textHash: h }); // claimed: a copy fetched while this one is read is skipped
  await readers.add(() => handle(post, entry.url, h));
}
await readers.drain();
for (const e of readers.errors) console.error(`  a post failed: ${e.message}`);

const { pool, merged } = fuse([...old, ...fresh]);
writeFileSync(poolPath, JSON.stringify({ updatedAt: new Date().toISOString(), listings: pool, merged }, null, 2));
console.log(`\ndone: ${JSON.stringify(stats)}, already-read skipped ${nav.skipped}, duplicates merged ${merged.length}, pool ${pool.length}`);
console.log(`pool: ${poolPath}`);
