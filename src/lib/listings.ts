import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { compatibility } from "./compat";
import { imageUrl } from "./uploads";

export const listingCardInclude = {
  photos: { orderBy: { order: "asc" }, take: 1 },
  flatmates: { include: { user: { include: { profile: true } } } },
  owner: { select: { id: true, name: true, avatarUrl: true, verifiedEduEmail: true } },
} satisfies Prisma.ListingInclude;

export type ListingCardData = Prisma.ListingGetPayload<{ include: typeof listingCardInclude }>;

export const coverUrl = (l: { photos: { url: string }[] }, thumb = true) =>
  l.photos[0] ? imageUrl(l.photos[0].url, thumb) : null;

/** Compatibility of a seeker with the people who live in the listing (linked flatmates incl. the owner if they live there). */
export function listingCompat(
  l: ListingCardData,
  seeker: { id: string; profile: Parameters<typeof compatibility>[0] } | null,
) {
  if (!seeker || l.ownerId === seeker.id) return null;
  const mates = l.flatmates.filter((f) => f.user && f.user.id !== seeker.id).map((f) => f.user!.profile);
  return compatibility(seeker.profile, mates);
}

export type SearchFilters = {
  q?: string;
  min?: string;
  max?: string;
  district?: string;
  line?: string;
  station?: string;
  from?: string;
  gender?: string;
  lang?: string;
  reg?: string;
  tax?: string;
  subsidy?: string;
  separate?: string;
  furnished?: string;
  sort?: string;
  view?: string;
  nc?: string; // hide lifestyle conflicts (smoking/pets)
  page?: string;
};

export function buildWhere(f: SearchFilters, stationIds: string[] | null, hiddenOwners: string[] = []): Prisma.ListingWhereInput {
  const and: Prisma.ListingWhereInput[] = [{ status: "active" }, { owner: { bannedAt: null } }];
  if (hiddenOwners.length) and.push({ ownerId: { notIn: hiddenOwners } });
  const num = (v?: string) => (v && /^\d+$/.test(v) ? parseInt(v, 10) : undefined);
  const min = num(f.min), max = num(f.max);
  if (min !== undefined || max !== undefined) and.push({ rent: { gte: min, lte: max } });
  if (f.district) and.push({ district: f.district });
  if (f.station) and.push({ nearestMrt: f.station });
  else if (stationIds) and.push({ nearestMrt: { in: stationIds } });
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) and.push({ availableFrom: { lte: new Date(`${f.from}T23:59:59+08:00`) } });
  if (f.gender === "female" || f.gender === "male") and.push({ householdGender: { in: ["any", f.gender] } });
  if (f.lang) and.push({ languages: { has: f.lang } });
  if (f.reg) and.push({ canRegister: true });
  if (f.tax) and.push({ canTaxDeclare: true });
  if (f.subsidy) and.push({ canSubsidy: true });
  if (f.separate) and.push({ contractType: "separate" });
  if (f.furnished) and.push({ furnished: true });
  const q = f.q?.trim();
  if (q) {
    and.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  return { AND: and };
}

export async function searchListings(f: SearchFilters, stationIds: string[] | null, hiddenOwners: string[] = []) {
  const orderBy: Prisma.ListingOrderByWithRelationInput =
    f.sort === "price_asc" ? { rent: "asc" } : f.sort === "price_desc" ? { rent: "desc" } : { createdAt: "desc" };
  return db.listing.findMany({ where: buildWhere(f, stationIds, hiddenOwners), include: listingCardInclude, orderBy, take: 300 });
}

/** Median rent per district (active listings) – used to flag suspiciously cheap listings. */
export async function districtMedians(): Promise<Record<string, number>> {
  const rows = await db.$queryRaw<{ district: string; median: number }[]>`
    SELECT district, percentile_cont(0.5) WITHIN GROUP (ORDER BY rent) AS median
    FROM "Listing" WHERE status = 'active' AND demo = false GROUP BY district HAVING count(*) >= 3`;
  return Object.fromEntries(rows.map((r) => [r.district, Number(r.median)]));
}
