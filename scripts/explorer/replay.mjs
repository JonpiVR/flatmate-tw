// Test harness: runs the checker on model answers saved as files (e.g. from another model standing in
// for the gateway), next to the rule reader, without calling any API.
//   node scripts/explorer/replay.mjs data/explorer/llm-out
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { extract } from "./fetcher.mjs";
import { check } from "./checker.mjs";

const dir = process.argv[2] ?? "data/explorer/llm-out";
const pool = JSON.parse(readFileSync("data/explorer/pool.json", "utf8")).listings;
const KEYS = ["rentMin", "rentMax", "depositMonths", "sizePing", "kind", "district", "petsAllowed", "cookingAllowed", "flatmates", "guests", "noise"];
let pass = 0, n = 0;
for (const l of pool) {
  const f = join(dir, `${l.id}.json`);
  if (!existsSync(f)) continue;
  n++;
  const post = { url: l.source.url, board: l.source.board, author: l.source.author, postedAt: l.source.postedAt, title: l.title, text: l.postText, images: [] };
  let answer;
  try { answer = JSON.parse(readFileSync(f, "utf8")); } catch { console.log(`${l.id}: answer is not valid JSON`); continue; }
  const model = await extract(post, null, answer);
  const rules = await extract(post);
  const c = check(model, post);
  if (c.ok) pass++;
  console.log(`\n${c.ok ? "PASS" : "FLAG"} ${l.title}`);
  for (const k of KEYS) {
    const a = JSON.stringify(model[k]), b = JSON.stringify(rules[k]);
    if (a !== "null" || b !== "null") console.log(`  ${k.padEnd(14)} model ${a?.slice(0, 40)}${a !== b ? `   (rules ${b?.slice(0, 30)})` : ""}`);
  }
  console.log(`  unknown: model ${model.unknown.length}, rules ${rules.unknown.length}`);
  if (c.issues.length) console.log(`  issues: ${c.issues.join(" | ")}`);
}
console.log(`\n${pass}/${n} model answers passed the checker (${readdirSync(dir).length} files)`);
