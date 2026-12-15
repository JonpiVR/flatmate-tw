// Navigator agent: decides which post to read next and remembers everything already read,
// so the team never circles back to the same post (by URL) or the same text (by content hash).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { politeFetch, decodeHtml } from "./lib.mjs";

const BASE = "https://www.ptt.cc";

export class Navigator {
  constructor(ledgerPath) {
    this.path = ledgerPath;
    this.ledger = existsSync(ledgerPath)
      ? JSON.parse(readFileSync(ledgerPath, "utf8"))
      : { posts: {}, hashes: {}, boards: {} };
    this.skipped = 0;
  }

  save() {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.ledger, null, 2));
  }

  seenUrl(url) {
    return !!this.ledger.posts[url];
  }

  /** Text hash already read under another URL (a repost)? Returns the first URL. */
  seenHash(h) {
    return this.ledger.hashes[h] ?? null;
  }

  mark(url, { status, textHash, id }) {
    this.ledger.posts[url] = { status, textHash: textHash ?? null, id: id ?? null, at: new Date().toISOString() };
    if (textHash && !this.ledger.hashes[textHash]) this.ledger.hashes[textHash] = url;
    this.save();
  }

  /** Undo a claim made with mark(…, {status: "reading"}) when reading the post failed. */
  release(url, textHash) {
    delete this.ledger.posts[url];
    if (textHash && this.ledger.hashes[textHash] === url) delete this.ledger.hashes[textHash];
    this.save();
  }

  /** The same author's same title read (or being read) under another URL within maxAgeDays? A new vacancy months later is read again. */
  sameOfferRead(e, maxAgeDays) {
    const url = (this.ledger.titles ?? {})[titleKey(e)];
    if (!url || url === e.url) return false;
    const ts = url.match(/\/M\.(\d{9,10})\./);
    return !ts || Date.now() - Number(ts[1]) * 1000 <= maxAgeDays * 86400e3;
  }

  /**
   * Walks a board's index pages from newest to older and yields post links worth one request each.
   * One index (or search) page is one request and lists up to 20 posts with title, author and date, so everything that
   * can be decided from that list is decided here, before any post is fetched:
   *   already read (URL) · 徵 (someone looking for a room) / 公告 · Re: replies · titles saying it is rented (已租出) ·
   *   older than `maxAgeDays` (the post id M.<unix time> is its posting time) ·
   *   the same author's same title as a post already read or listed (landlords bump the same offer every few days;
   *   the list is newest first, so the newest copy is the one read).
   * With `search` it walks PTT's own board search for that word (one area a user asked for) instead of the index.
   */
  async *posts(board, { maxPages = 2, cityFilter = null, search = null, maxAgeDays = MAX_AGE_DAYS } = {}) {
    let page = search ? `${BASE}/bbs/${board}/search?q=${encodeURIComponent(search)}` : `${BASE}/bbs/${board}/index.html`;
    this.ledger.titles ??= {};
    for (let i = 0; i < maxPages && page; i++) {
      console.log(`navigator: index ${page}`);
      const html = await politeFetch(page);
      const prev = html.match(/<a class="btn wide" href="([^"]+)">&lsaquo; 上頁/);
      page = prev ? BASE + decodeHtml(prev[1]) : null;
      const entries = parseIndex(html).reverse(); // newest first
      let tooOld = 0;
      for (const e of entries) {
        if (this.seenUrl(e.url)) {
          this.skipped++;
          continue;
        }
        const why = skipReason(e, maxAgeDays) ?? (this.sameOfferRead(e, maxAgeDays) ? "repost_title" : null);
        if (why) {
          this.skipped++;
          if (why === "skipped_old") tooOld++;
          this.mark(e.url, { status: why });
          continue;
        }
        if (cityFilter && !cityFilter.some((c) => e.title.includes(c))) continue; // not marked: may match a later search
        this.ledger.titles[titleKey(e)] = e.url; // claimed: older copies of this offer are skipped
        yield e;
      }
      if (entries.length && tooOld === entries.length) break; // a whole page of old posts: older pages only get older
    }
  }
}

const MAX_AGE_DAYS = Number(process.env.EXPLORER_MAX_AGE_DAYS ?? 60);

/** The rows of a PTT index or search page: url, title, author, postedAt (from the post id). Deleted posts have no link. */
export function parseIndex(html) {
  return [...html.matchAll(/<div class="r-ent">([^]*?)<div class="mark">/g)].flatMap(([, row]) => {
    const a = row.match(/<div class="title">\s*<a href="(\/bbs\/[^"]+\.html)">([^<]*)<\/a>/);
    if (!a) return [];
    const ts = a[1].match(/\/M\.(\d{9,10})\./);
    return [{
      url: BASE + a[1],
      title: decodeHtml(a[2]).trim(),
      author: decodeHtml(row.match(/<div class="author">([^<]*)<\/div>/)?.[1] ?? "").trim() || null,
      postedAt: ts ? new Date(Number(ts[1]) * 1000) : null,
    }];
  });
}

const titleKey = (e) => `${e.author ?? ""}|${e.title.replace(/\s+/g, "")}`;

/** Why a row isn't worth fetching, from the list alone; null if it is. */
export function skipReason(e, maxAgeDays = MAX_AGE_DAYS, now = Date.now()) {
  if (/^\[?(徵|公告)/.test(e.title) || /\[徵/.test(e.title)) return "skipped_not_offer";
  if (/^(Re|RE|回覆)\s*[:：]/.test(e.title)) return "skipped_reply";
  if (/已租出|已出租|已租掉|租出去了|\[已租/.test(e.title)) return "skipped_rented";
  if (e.postedAt && now - e.postedAt.getTime() > maxAgeDays * 86400e3) return "skipped_old";
  return null;
}
