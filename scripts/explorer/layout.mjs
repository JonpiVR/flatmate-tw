// Apartment layout from Taiwanese room posts: "3房2廳1衛", "三房兩廳一衛", "格局：2房1廳".
// Shared by the fetcher (rule reader), the checker (does the number really stand in the post?) and backfill-layout.mjs.
// Always the layout of the whole apartment, also when only one room in it is for rent.

const ZH = { 零: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const N = "([0-9０-９]{1,2}|[零一二兩三四五六七八九十])";
const num = (s) => (s == null ? null : ZH[s] ?? Number(s.replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))));

// 房 must be followed by 廳 or 衛, so "雅房", "套房", "1房東" never count; "3房" alone only on a 格局 line.
const FULL = new RegExp(`${N}\\s*房\\s*(?:${N}\\s*廳)?\\s*(?:${N}\\s*(?:衛浴|衛|浴))?`, "g");
const LAYOUT_LINE = /格局|房型|房間數/;

/** Finds the layout: { bedrooms, livingRooms, bathrooms, evidence } or null.
 *  Several mentions (title "三房兩廳", then "格局：3房2廳1衛")? A 格局 line wins, then the most complete one. */
export function findLayout(text) {
  let best = null, bestScore = -1;
  for (const line of String(text ?? "").split("\n")) {
    const onLayoutLine = LAYOUT_LINE.test(line);
    for (const m of line.matchAll(FULL)) {
      const [quote, b, l, w] = m;
      if (l == null && w == null && !onLayoutLine) continue;
      const bedrooms = num(b);
      if (!(bedrooms >= 1 && bedrooms <= 10)) continue;
      const score = (onLayoutLine ? 10 : 0) + (l != null) + (w != null);
      if (score > bestScore) {
        bestScore = score;
        best = { bedrooms, livingRooms: num(l), bathrooms: num(w), evidence: quote.trim() };
      }
    }
  }
  return best;
}

export const LAYOUT_FIELDS = { bedrooms: "房", livingRooms: "廳", bathrooms: "衛|浴" };

/** For the checker: does `quote` write the count `n` right before its unit (3 -> "3房", "３房", "三房")? */
export function quoteHasCount(quote, n, field) {
  const zh = Object.entries(ZH).filter(([, v]) => v === n).map(([k]) => k);
  const full = String(n).replace(/\d/g, (d) => String.fromCharCode(d.charCodeAt(0) + 0xfee0));
  const re = new RegExp(`(?<![0-9０-９])(?:${[String(n), full, ...zh].join("|")})\\s*(?:${LAYOUT_FIELDS[field]})`);
  return re.test(String(quote ?? ""));
}
