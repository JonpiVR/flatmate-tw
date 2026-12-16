// Refresh ONE stored listing, only when it is about to be probed or shown and our copy is older than a day.
//   node scripts/explorer/refresh.mjs <listing id> [--force]
// Re-reads that single post: is it still up, did the text (price, rules) change? Nothing else is fetched.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readPost } from "./fetcher.mjs";
import { readPostFully } from "./loop.mjs";
import { judge } from "./judge.mjs";
import { hash } from "./lib.mjs";

const id = process.argv[2];
const poolPath = join(process.cwd(), "data", "explorer", "pool.json");
const data = JSON.parse(readFileSync(poolPath, "utf8"));
const i = data.listings.findIndex((l) => l.id === id);
if (i < 0) { console.error(`no listing ${id} in the pool`); process.exit(1); }
const old = data.listings[i];
const age = Date.now() - new Date(old.fetchedAt).getTime();
if (age < 24 * 3600e3 && !process.argv.includes("--force")) {
  console.log(`fresh enough (${Math.round(age / 3600e3)} h old): no fetch`);
  process.exit(0);
}

let post;
try {
  post = await readPost(old.source.url);
} catch (e) {
  if (/HTTP 404/.test(e.message)) {
    data.listings[i] = { ...old, gone: true, checkedAt: new Date().toISOString() };
    writeFileSync(poolPath, JSON.stringify(data, null, 2));
    console.log("post was deleted: marked as gone");
    process.exit(0);
  }
  throw e;
}
if (hash(post.text) === old.textHash) { // unchanged text: no AI call
  data.listings[i] = { ...old, fetchedAt: new Date().toISOString() };
  console.log("unchanged");
} else {
  const fresh = await readPostFully(post);
  const changed = ["rentMin", "rentMax", "depositMonths"].filter((k) => fresh[k] !== old[k]);
  data.listings[i] = { ...fresh, ...judge(fresh, post.text), photos: old.photos, postText: post.text, changed };
  console.log(`post changed${changed.length ? `: ${changed.join(", ")}` : ""}`);
}
writeFileSync(poolPath, JSON.stringify(data, null, 2));
