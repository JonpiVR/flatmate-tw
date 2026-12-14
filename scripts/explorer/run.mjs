// Explorer team: navigator → fetcher → checker → fuse. Writes data/explorer/pool.json (gitignored).
//   node scripts/explorer/run.mjs --board Rent_tao --max 10 --pages 2 [--city 桃園,林口]
// With AI_API_KEY + AI_BASE_URL in .env the fetcher uses the LLM; otherwise it parses PTT's template.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { Navigator } from "./navigator.mjs";
import { readPost, extract } from "./fetcher.mjs";
import { findPhotos } from "./photos.mjs";
import { check } from "./checker.mjs";
import { fuse } from "./fuse.mjs";
import { AI_ENABLED } from "./lib.mjs";

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const board = arg("board", "Rent_tao");
const max = Number(arg("max", 10));
const maxPages = Number(arg("pages", 2));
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

for await (const entry of nav.posts(board, { maxPages, cityFilter })) {
  if (stats.read >= max) break;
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
  let listing = await extract(post);
  const firstSeen = nav.seenHash(listing.textHash);
  if (firstSeen) {
    stats.repostsSkipped++;
    nav.mark(entry.url, { status: "repost", textHash: listing.textHash });
    console.log(`  navigator: same text as ${firstSeen}, skipped`);
    continue;
  }
  let result = check(listing, post);
  let status = "pass";
  if (!result.ok && listing.extractedBy === "llm") {
    console.log(`  checker: sent back (${result.issues.join("; ")})`);
    listing = await extract(post, result.issues);
    result = check(listing, post);
    status = "pass_on_retry";
  }
  if (!result.ok) status = "flagged";
  stats[{ pass: "passed", pass_on_retry: "passedOnRetry", flagged: "flagged" }[status]]++;
  listing.check = { status, issues: result.issues, warnings: result.warnings };
  listing.postText = post.text;
  console.log(`  checker: ${status}${result.issues.length ? ` – ${result.issues.join("; ")}` : ""}`);
  await findPhotos(listing, post, join(OUT, "photos"));
  fresh.push(listing);
  nav.mark(entry.url, { status, textHash: listing.textHash, id: listing.id });
}

const { pool, merged } = fuse([...old, ...fresh]);
writeFileSync(poolPath, JSON.stringify({ updatedAt: new Date().toISOString(), listings: pool, merged }, null, 2));
console.log(`\ndone: ${JSON.stringify(stats)}, already-read skipped ${nav.skipped}, duplicates merged ${merged.length}, pool ${pool.length}`);
console.log(`pool: ${poolPath}`);
