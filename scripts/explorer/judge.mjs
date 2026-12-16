// Judge step: what kind of offer a post is, and for whole flats how many people may live in each bedroom.
//   offerType  room        – one room with its own bathroom (套房)
//              shared_room – one room, bathroom shared (雅房)
//              whole_flat  – the whole apartment is for rent (整層 / 整棟 / 整戶 / 透天)
//   roomSeats  whole flats only: one entry per bedroom, { room, seats, bed, quote }.
//              1 seat per bedroom; 2 only where the post itself allows it (可住2人, 可住兩人, 2人入住 …).
//              Never more than the post says: we don't put more people in a room than the landlord allows.
//   bed        "double" | "single" | null, from 雙人床 / 單人床 on the same line. A second person in a room with a
//              single bed brings a mattress.
// Every decision keeps the words it came from (offerQuote, roomSeats[].quote), like every other fact we store.
// Offer type: the reader agent's own call (aiOffer, from translate.mjs) when the words it quotes really stand in the
// post – it can tell that a "三房兩廳" for one rent is a whole flat without the word 整層. Otherwise (no AI key, no
// call, or a quote not in the post) the fixed keywords below decide, so the same post always gives the same answer.
// Seats per bedroom stay rule-based: never more people in a room than the post's own words allow.
import { quoteHasCount } from "./layout.mjs";
import { normalize } from "./lib.mjs";

// Bump when the rules here or in layout.mjs change: the worker then re-reads every stored room once (rejudge.mjs).
export const JUDGE_VERSION = 2; // 2: the reader agent decides the offer type, keywords are the fallback

const WHOLE = /整層|整棟|整戶|整間出租|全層|透天/;
const SHARED = /雅房/;
const OWN = /套房/;

const TWO = "(?:2|２|兩|二)";
const SEATS2 = new RegExp(`(?:可住|可入住|可供|適合|可|限)\\s*${TWO}\\s*(?:人|位)|${TWO}\\s*人\\s*(?:入住|同住|居住)`);
const ROOM_NAME = /主臥|次臥|小臥|大房|小房|(?:臥室|房間|房)\s*[A-Da-d一二三四五1-5１-５]/;
const EVERY_ROOM = /每(?:間|個)?房|各房|房間皆|每間臥室/;

function snippet(line, idx, len = 28) {
  const start = Math.max(0, idx - 10);
  return line.slice(start, start + len).trim();
}

/** offerType from the title first (the poster's own label), then the 類型 field, then the text. */
export function judgeOffer({ title = "", kind = "", text = "" }) {
  const sources = [["title", title], ["kind", kind ?? ""]];
  for (const [, raw] of sources) {
    const s = raw.replace(/^\s*\[[^\]]*\]\s*/, ""); // PTT's [性別/城市/區] tag is not part of the offer
    const quote = (re) => snippet(s, s.search(re), 24);
    // "整層共5間雅房" is rooms in a flat, not the flat: a room word in the title wins over 整層.
    if (SHARED.test(s)) return { offerType: "shared_room", offerQuote: quote(SHARED) };
    if (OWN.test(s) && !WHOLE.test(s)) return { offerType: "room", offerQuote: quote(OWN) };
    if (WHOLE.test(s)) return { offerType: "whole_flat", offerQuote: quote(WHOLE) };
  }
  for (const line of String(text).split("\n")) {
    const m = line.match(WHOLE);
    if (m && !SHARED.test(line)) return { offerType: "whole_flat", offerQuote: snippet(line, m.index) };
  }
  return { offerType: null, offerQuote: null };
}

/** For a whole flat with `bedrooms` bedrooms: seats per bedroom from the post. */
export function judgeSeats(text, bedrooms) {
  if (!(bedrooms >= 1 && bedrooms <= 10)) return null;
  const rooms = Array.from({ length: bedrooms }, (_, i) => ({ room: i === 0 ? "bedroom1" : `bedroom${i + 1}`, seats: 1, bed: null, quote: null }));
  const lines = String(text).split("\n");
  let nextNamed = 0;
  for (const line of lines) {
    const m = line.match(SEATS2);
    if (!m) continue;
    const bed = /雙人床/.test(line) ? "double" : /單人床/.test(line) ? "single" : null;
    const quote = snippet(line, Math.max(0, (line.match(ROOM_NAME)?.index ?? m.index)), 40);
    if (EVERY_ROOM.test(line)) {
      for (const r of rooms) Object.assign(r, { seats: 2, bed: bed ?? r.bed, quote });
      continue;
    }
    // Which room? 主臥/大房 is the first bedroom; another named room takes the next free one.
    const name = line.match(ROOM_NAME)?.[0] ?? "";
    let i = /主臥|大房/.test(name) ? 0 : -1;
    if (i < 0) {
      const n = name.match(/[1-5１-５一二三四五A-Da-d]/)?.[0];
      const idx = n ? ({ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, A: 1, B: 2, C: 3, D: 4, a: 1, b: 2, c: 3, d: 4 }[n] ?? Number(n.replace(/[１-５]/, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)))) - 1 : -1;
      i = idx >= 0 && idx < rooms.length ? idx : rooms.findIndex((r, j) => j >= nextNamed && r.seats === 1);
    }
    if (i < 0) continue;
    // A line without a room name in a multi-bedroom flat is too vague to put 2 people in a room: skipped.
    if (!name && rooms.length > 1) continue;
    Object.assign(rooms[i], { seats: 2, bed, quote });
    nextNamed = Math.max(nextNamed, i + 1);
  }
  // Bed type mentioned for the master bedroom without "2 people"? Keep it for the room page.
  for (const line of lines) {
    if (/主臥|大房/.test(line) && !rooms[0].bed) rooms[0].bed = /雙人床/.test(line) ? "double" : /單人床/.test(line) ? "single" : null;
  }
  return rooms;
}

const AI_TYPES = ["whole_flat", "room", "shared_room"];

/** The reader agent's call, if it holds: a known type, backed by words that stand in the title, 類型 or text. */
export function checkedAiOffer(ai, { title = "", kind = "", text = "" }) {
  if (!ai || !AI_TYPES.includes(ai.offerType) || typeof ai.quote !== "string") return null;
  const q = normalize(ai.quote);
  if (q.length < 2 || !normalize(`${title}\n${kind ?? ""}\n${text}`).includes(q)) return null;
  const n = ai.bedrooms;
  const bedrooms = Number.isInteger(n) && n >= 1 && n <= 10 && quoteHasCount(ai.quote, n, "bedrooms") ? n : null;
  return { offerType: ai.offerType, offerQuote: ai.quote.trim(), bedrooms };
}

/** Everything the judge adds to a listing. `listing` needs title, kind, bedrooms (and aiOffer if the agent read it);
 *  `text` is the post text. Adds `bedrooms` only when the agent's quote proves a count the layout reader missed. */
export function judge(listing, text) {
  const ai = checkedAiOffer(listing.aiOffer, { title: listing.title, kind: listing.kind, text });
  const bedrooms = listing.bedrooms ?? ai?.bedrooms ?? null;
  // a whole flat needs a bedroom count (seats come from it); without one the keywords decide as before
  const o = ai && (ai.offerType !== "whole_flat" || bedrooms >= 1) ? ai : judgeOffer({ title: listing.title, kind: listing.kind, text });
  const roomSeats = o.offerType === "whole_flat" ? judgeSeats(text, bedrooms) : null;
  return {
    offerType: o.offerType,
    offerQuote: o.offerQuote,
    roomSeats,
    seatsTotal: roomSeats ? roomSeats.reduce((n, r) => n + r.seats, 0) : null,
    ...(listing.bedrooms == null && o === ai && ai.bedrooms != null ? { bedrooms: ai.bedrooms } : {}),
  };
}
