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

  /**
   * Walks a board's index pages from newest to older and yields post links not read before.
   * Titles starting with 徵 (someone looking for a room) or announcements are skipped.
   * With `search` it walks PTT's own board search for that word (one area a user asked for) instead of the index.
   */
  async *posts(board, { maxPages = 2, cityFilter = null, search = null } = {}) {
    let page = search ? `${BASE}/bbs/${board}/search?q=${encodeURIComponent(search)}` : `${BASE}/bbs/${board}/index.html`;
    for (let i = 0; i < maxPages && page; i++) {
      console.log(`navigator: index ${page}`);
      const html = await politeFetch(page);
      const prev = html.match(/<a class="btn wide" href="([^"]+)">&lsaquo; 上頁/);
      page = prev ? BASE + decodeHtml(prev[1]) : null;
      const entries = [...html.matchAll(/<div class="title">\s*<a href="(\/bbs\/[^"]+\.html)">([^<]*)<\/a>/g)]
        .map((m) => ({ url: BASE + m[1], title: decodeHtml(m[2]).trim() }))
        .reverse(); // newest first
      for (const e of entries) {
        if (this.seenUrl(e.url)) {
          this.skipped++;
          continue;
        }
        if (/^\[?(徵|公告)/.test(e.title) || /\[徵/.test(e.title)) {
          this.mark(e.url, { status: "skipped_not_offer" });
          continue;
        }
        if (cityFilter && !cityFilter.some((c) => e.title.includes(c))) continue; // not marked: may match a later search
        yield e;
      }
    }
  }
}
