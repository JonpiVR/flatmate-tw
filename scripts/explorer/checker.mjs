// Checker agent: verifies the fetcher's JSON against the post itself. It does not trust the fetcher:
// every filled field must have evidence that really appears in the post, and every number must appear in that evidence.
import { normalize } from "./lib.mjs";
import { LAYOUT_FIELDS, quoteHasCount } from "./layout.mjs";

const digits = (n) => String(n);
const asWan = (n) => (n % 1000 === 0 ? [`${n / 10000}萬`, `${n / 1000}k`, `${n / 1000}K`] : []);

export function check(listing, post) {
  const issues = [];
  const text = normalize(`${post.title}\n${post.text}`).replace(/\[phone\]/g, "");
  const textRaw = `${post.title}\n${post.text}`.replace(/,/g, "");

  for (const [field, quote] of Object.entries(listing.evidence)) {
    const value = listing[field];
    if (value === null || value === undefined || field === "titleEn") continue; // a translation is not in the post
    if (!quote) { issues.push(`${field}: no evidence given`); continue; }
    const q = normalize(String(quote).replace(/\[phone\]/g, ""));
    if (q && !text.includes(q)) { issues.push(`${field}: evidence "${String(quote).slice(0, 40)}" is not in the post`); continue; }
    if (field in LAYOUT_FIELDS) {
      // "三房" counts as 3: the number must stand right before 房 / 廳 / 衛 in the quoted words
      if (typeof value === "number" && !quoteHasCount(quote, value, field)) issues.push(`${field}: ${value} does not match "${String(quote).slice(0, 20)}"`);
      continue;
    }
    if (typeof value === "number" && field !== "depositMonths") {
      // whole numbers only: 2400 must not pass because the post says 24000
      const forms = [digits(value), ...asWan(value)].map((f) => new RegExp(`(?<![0-9.])${f.replace(".", "\\.")}(?![0-9])`));
      if (!forms.some((re) => re.test(String(quote).replace(/,/g, "")) || re.test(textRaw)))
        issues.push(`${field}: ${value} does not appear in the post`);
    }
  }

  // types: a model may answer "10~12" or "about 6" where a number belongs
  for (const k of ["rentMin", "rentMax", "depositMonths", "sizePing"])
    if (listing[k] !== null && typeof listing[k] !== "number") issues.push(`${k}: "${listing[k]}" is not a number`);
  for (const k of Object.keys(LAYOUT_FIELDS))
    if (listing[k] != null && !(Number.isInteger(listing[k]) && listing[k] >= 0 && listing[k] <= 10)) issues.push(`${k}: "${listing[k]}" is not a whole number from 0 to 10`);
  for (const k of ["petsAllowed", "smokingAllowed", "cookingAllowed"])
    if (listing[k] !== null && typeof listing[k] !== "boolean") issues.push(`${k}: "${listing[k]}" is not true/false`);

  // sanity rules
  if (listing.rentMin && (listing.rentMin < 1000 || listing.rentMin > 200000)) issues.push(`rentMin ${listing.rentMin} looks wrong`);
  if (listing.rentMin && listing.rentMax && listing.rentMin > listing.rentMax) issues.push("rentMin is above rentMax");
  if (!listing.rentMin && !listing.rentMax) issues.push("no rent found");
  const warnings = [];
  if (listing.depositMonths > 2) warnings.push("deposit over 2 months (legal cap for residential leases)");
  if (/匯款|先付|訂金/.test(post.text) && /(看房前|保留)/.test(post.text)) warnings.push("asks for money before a viewing");

  return { ok: issues.length === 0, issues, warnings };
}
