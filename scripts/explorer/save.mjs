// Shared by import.mjs (whole pool) and worker.mjs (one area search): explorer listing -> ExternalListing row.
// The exact address is deliberately never stored (CLAUDE.md: exact addresses are never public).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PHONE_RE } from "./lib.mjs";

// District ids and centres from src/lib/districts.ts (parsed, so these plain scripts need no TS build).
const DISTRICTS = [...readFileSync(join(process.cwd(), "src/lib/districts.ts"), "utf8")
  .matchAll(/id: "([^"]+)", zh: "([^"]+)", en: "[^"]*", city: "[^"]+", lat: ([\d.]+), lng: ([\d.]+)/g)]
  .map((m) => ({ id: m[1], zh: m[2], lat: Number(m[3]), lng: Number(m[4]) }));

export function matchDistrict(raw) {
  if (!raw) return null;
  const r = raw.replace(/區$/, "");
  return DISTRICTS.find((d) => d.zh.replace(/區$/, "") === r) ?? null;
}

export function toRow(l) {
  const d = matchDistrict(l.district);
  return {
    source: l.source.site,
    sourceBoard: l.source.board,
    sourceUrl: l.source.url,
    sourceAuthor: l.source.author,
    postedAt: l.source.postedAt,
    title: l.title,
    titleEn: l.titleEn ?? null,
    summaryEn: l.summaryEn ?? null,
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
    bedrooms: Number.isInteger(l.bedrooms) ? l.bedrooms : null,
    livingRooms: Number.isInteger(l.livingRooms) ? l.livingRooms : null,
    bathrooms: Number.isInteger(l.bathrooms) ? l.bathrooms : null,
    offerType: l.offerType ?? null,
    offerQuote: l.offerQuote ?? null,
    aiOffer: l.aiOffer ?? undefined,
    roomSeats: l.roomSeats ?? undefined,
    seatsTotal: Number.isInteger(l.seatsTotal) ? l.seatsTotal : null,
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
}
