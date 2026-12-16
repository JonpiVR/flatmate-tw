// Checks what the navigator decides from one index page alone, before any post is fetched.
// Run: node scripts/explorer/test-navigator.mjs (no network: the page is made up, fetch is faked).
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.EXPLORER_MIN_DELAY_MS = "1";
const { Navigator, parseIndex } = await import("./navigator.mjs");
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? "ok  " : "FAIL"} ${msg}`); if (!cond) failed++; };

const now = Math.floor(Date.now() / 1000), day = 86400;
let n = 0; // the part after the time makes each made-up URL unique, as on PTT
const row = (ts, author, title) => `<div class="r-ent"><div class="nrec"></div><div class="title">
  <a href="/bbs/Rent_tao/M.${ts}.A.${(n++).toString(16).toUpperCase().padStart(3, "0")}.html">${title}</a></div><div class="meta"><div class="author">${author}</div><div class="date"> 1/01</div></div><div class="mark"></div></div>`;
const deleted = `<div class="r-ent"><div class="title">(本文已被刪除) [someone]</div><div class="meta"><div class="author">-</div></div><div class="mark"></div></div>`;
// index pages list oldest first
const page = [
  row(now - 90 * day, "old", "[無/台北/大安] 三個月前的套房"),
  row(now - 9 * day, "landlord", "[無/台北/永和] 套房 福和橋附近"),
  deleted,
  row(now - 6 * day, "seeker", "[徵求] 大安區雅房"),
  row(now - 5 * day, "tenant", "Re: [無/台北/中山] 獨立套房"),
  row(now - 4 * day, "done", "[已租出][無/台北/信義] 雅房"),
  row(now - 3 * day, "landlord", "[無/台北/永和]  套房 福和橋附近"), // bumped again, extra space
  row(now - 2 * day, "other", "[無/台北/永和] 套房 福和橋附近"), // same title, other author: a different offer
  row(now - 1 * day, "landlord", "[無/台北/永和] 套房 福和橋附近"), // newest bump
  row(now - 1 * day, "fresh", "[女/台北/中山] 獨立套房 近行天宮"),
].join("\n");

const rows = parseIndex(page);
ok(rows.length === 9, `parse: 9 rows with links, deleted post left out (${rows.length})`);
ok(rows[1].author === "landlord" && rows[1].postedAt.getTime() === (now - 9 * day) * 1000, "parse: author and posting time from the post id");

let fetches = 0;
globalThis.fetch = async () => { fetches++; return new Response(page); };
const nav = new Navigator(join(mkdtempSync(join(tmpdir(), "nav-")), "ledger.json"));
const got = [];
for await (const e of nav.posts("Rent_tao", { maxPages: 1 })) { got.push(e); nav.mark(e.url, { status: "pass" }); } // as the worker does after reading
const st = (ts) => Object.entries(nav.ledger.posts).find(([u]) => u.includes(`M.${ts}.`))?.[1].status;
ok(fetches === 1, `one request for the whole page (${fetches})`);
ok(got.length === 3, `3 of 9 worth fetching: ${got.map((e) => e.author).join(", ")}`);
ok(got.find((e) => e.author === "landlord")?.postedAt.getTime() === (now - day) * 1000, "newest copy of the bumped offer is the one kept");
ok(got.some((e) => e.author === "other"), "same title by another author is kept");
ok(st(now - 90 * day) === "skipped_old" && st(now - 6 * day) === "skipped_not_offer" && st(now - 5 * day) === "skipped_reply" && st(now - 4 * day) === "skipped_rented",
  "old, 徵, Re: and 已租出 are skipped and remembered");
ok(st(now - 3 * day) === "repost_title" && st(now - 9 * day) === "repost_title", "older bumps of the same offer skipped");

// next run: the bumped offer posted again tomorrow is still skipped; nothing already listed is fetched again
const page2 = page + row(now, "landlord", "[無/台北/永和] 套房 福和橋附近") + row(now, "new", "[無/台北/板橋] 雅房");
globalThis.fetch = async () => new Response(page2);
const got2 = [];
for await (const e of nav.posts("Rent_tao", { maxPages: 1 })) got2.push(e);
ok(got2.length === 1 && got2[0].author === "new", `second run: only the new offer (${got2.map((e) => e.author).join(", ")})`);

// a failed read releases the claim, so the post can be read next time
nav.release(got2[0].url);
ok(!nav.seenUrl(got2[0].url), "release: post can be read again");

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
