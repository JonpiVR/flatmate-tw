// Saves the explorer pool into the website's database (ExternalListing). Run after run.mjs, once a day.
//   node scripts/explorer/import.mjs
// Upserts by poolId, marks rooms the fuse step merged away, never stores the exact address.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { PHONE_RE } from "./lib.mjs";

try { process.loadEnvFile?.(); } catch {}

// District ids and centres from src/lib/districts.ts (parsed, so this plain script needs no TS build).
const DISTRICTS = [...readFileSync(join(process.cwd(), "src/lib/districts.ts"), "utf8")
  .matchAll(/id: "([^"]+)", zh: "([^"]+)", en: "[^"]*", city: "[^"]+", lat: ([\d.]+), lng: ([\d.]+)/g)]
  .map((m) => ({ id: m[1], zh: m[2], lat: Number(m[3]), lng: Number(m[4]) }));
const matchDistrict = (raw) => {
  if (!raw) return null;
  const r = raw.replace(/區$/, "");
  return DISTRICTS.find((d) => d.zh.replace(/區$/, "") === r) ?? null;
};

const pool = JSON.parse(readFileSync(join(process.cwd(), "data", "explorer", "pool.json"), "utf8"));
const db = new PrismaClient();
let saved = 0;

for (const l of pool.listings) {
  const d = matchDistrict(l.district);
  const data = {
    source: l.source.site,
    sourceBoard: l.source.board,
    sourceUrl: l.source.url,
    sourceAuthor: l.source.author,
    postedAt: l.source.postedAt,
    title: l.title,
    titleEn: l.titleEn ?? null,
    postText: (l.postText ?? "").replace(PHONE_RE, "[phone]"),
    textHash: l.textHash,
    city: l.city,
    districtRaw: l.district,
    district: d?.id ?? null,
    latApprox: d?.lat ?? null,
    lngApprox: d?.lng ?? null,
    kind: l.kind,
    rentMin: l.rentMin,
    rentMax: l.rentMax,
    depositMonths: typeof l.depositMonths === "number" ? Math.round(l.depositMonths) : null,
    sizePing: typeof l.sizePing === "number" ? l.sizePing : null,
    floor: l.floor,
    minStay: l.minStay,
    utilities: l.utilities,
    equipment: Array.isArray(l.equipment) ? l.equipment : [],
    genderRule: l.genderRule,
    petsAllowed: l.petsAllowed,
    smokingAllowed: l.smokingAllowed,
    cookingAllowed: l.cookingAllowed,
    lifestyle: { flatmates: l.flatmates, sleepSchedule: l.sleepSchedule, cleanliness: l.cleanliness, guests: l.guests, noise: l.noise },
    unknown: l.unknown,
    evidence: l.evidence ?? {},
    contact: l.contact ?? null,
    photos: (l.photos ?? []).map((p) => (p.src ? { src: p.src } : { link: p.link, site: p.site })),
    extractedBy: l.extractedBy,
    checkStatus: l.check?.status ?? "flagged",
    checkIssues: l.check?.issues ?? [],
    checkWarnings: l.check?.warnings ?? [],
    duplicates: l.duplicates ?? null,
    gone: !!l.gone,
    fetchedAt: new Date(l.fetchedAt),
  };
  // address is deliberately left out (CLAUDE.md: exact addresses are never public)
  await db.externalListing.upsert({ where: { poolId: l.id }, create: { poolId: l.id, ...data }, update: data });
  saved++;
}
// rooms the fuse step dropped as duplicates of another one
const dropped = (pool.merged ?? []).map((m) => m.dropped);
const removed = dropped.length ? (await db.externalListing.deleteMany({ where: { poolId: { in: dropped } } })).count : 0;
console.log(`import: ${saved} saved, ${removed} duplicates removed`);
await db.$disconnect();
