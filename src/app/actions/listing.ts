"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { autoCheckListing } from "@/lib/trust";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { districtById } from "@/lib/districts";
import { stationById } from "@/lib/mrt";
import { approximate, locate } from "@/lib/geo";
import { CONTRACT_TYPES, GENDERS, HOUSEHOLD_GENDER, isOneOf, LANGUAGES, SHARED_SPACES } from "@/lib/options";
import { canPublishListing } from "@/lib/ratelimit";
import { deleteImage } from "@/lib/uploads";

const ageOrNull = (n: number | null) => (n !== null && Number.isFinite(n) && n >= 16 && n <= 99 ? n : null);

export type ListingFormResult = { error?: string; field?: string };

async function owned(listingId: string) {
  const user = await getUser();
  if (!user || !user.consentAt) return null;
  const l = await db.listing.findUnique({ where: { id: listingId } });
  if (!l || (l.ownerId !== user.id && user.role !== "admin")) return null;
  return { user, l };
}

/** Create or update a listing. Returns an error key (translated on the client) or redirects. */
export async function saveListing(form: FormData): Promise<ListingFormResult> {
  const user = await getUser();
  if (!user || !user.consentAt) return { error: "login" };
  const locale = String(form.get("locale") ?? "zh-TW");
  const id = String(form.get("id") ?? "");
  const s = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  const int = (k: string) => {
    const v = s(k).replace(/[,\s]/g, "");
    return /^\d+$/.test(v) ? parseInt(v, 10) : null;
  };
  const dec = (k: string) => {
    const v = parseFloat(s(k));
    return Number.isFinite(v) && v >= 0 ? v : null;
  };

  const title = s("title", 80);
  const description = s("description", 4000);
  const rent = int("rent");
  const district = s("district");
  const station = s("nearestMrt") || null;
  const contractType = s("contractType");
  const householdGender = s("householdGender") || "any";
  const availableFrom = s("availableFrom");
  const flatmateCount = int("flatmateCount") ?? 1;

  if (title.length < 4) return { error: "title", field: "title" };
  if (description.length < 20) return { error: "description", field: "description" };
  if (!rent || rent < 1000 || rent > 200000) return { error: "rent", field: "rent" };
  if (!districtById(district)) return { error: "district", field: "district" };
  if (station && !stationById(station)) return { error: "station", field: "nearestMrt" };
  if (!isOneOf(CONTRACT_TYPES, contractType)) return { error: "contract", field: "contractType" };
  if (!isOneOf(HOUSEHOLD_GENDER, householdGender)) return { error: "gender", field: "householdGender" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(availableFrom)) return { error: "date", field: "availableFrom" };
  if (flatmateCount < 0 || flatmateCount > 20) return { error: "flatmates", field: "flatmateCount" };

  const address = s("address", 200) || null;
  const data = {
    title,
    description,
    rent,
    deposit: int("deposit"),
    utilitiesNote: s("utilitiesNote", 300) || null,
    electricityPerKwh: dec("electricityPerKwh"),
    sizePing: dec("sizePing"),
    availableFrom: new Date(`${availableFrom}T00:00:00+08:00`),
    minStayMonths: int("minStayMonths"),
    furnished: form.get("furnished") === "on",
    district,
    nearestMrt: station,
    address,
    flatmateCount,
    sharedSpaces: form.getAll("sharedSpaces").filter((v) => isOneOf(SHARED_SPACES, v)) as string[],
    languages: form.getAll("languages").filter((v) => isOneOf(LANGUAGES, v)) as string[],
    householdGender,
    canRegister: form.get("canRegister") === "on",
    canTaxDeclare: form.get("canTaxDeclare") === "on",
    canSubsidy: form.get("canSubsidy") === "on",
    contractType: contractType as (typeof CONTRACT_TYPES)[number],
    seekingAgeMin: ageOrNull(int("seekingAgeMin")),
    seekingAgeMax: ageOrNull(int("seekingAgeMax")),
  };
  const livesHere = form.get("ownerLivesHere") === "on";
  const notes = form.getAll("flatmateNote").map((v) => String(v).trim().slice(0, 300));
  const genders = form.getAll("flatmateGender").map(String);
  const ages = form.getAll("flatmateAge").map((v) => ageOrNull(parseInt(String(v), 10)));
  const mateRows = notes
    .map((note, i) => ({ description: note || null, gender: isOneOf(GENDERS, genders[i]) ? genders[i] : null, age: ages[i] ?? null }))
    .filter((r) => r.description || r.gender || r.age)
    .slice(0, 8);

  let listingId = id;
  let prevLoc: { address: string | null; nearestMrt: string | null; district: string } | null = null;
  if (id) {
    const o = await owned(id);
    if (!o) return { error: "forbidden" };
    prevLoc = o.l;
    await db.listing.update({ where: { id }, data });
  } else {
    const created = await db.listing.create({ data: { ...data, ownerId: user.id, status: "draft", flatmateInvite: randomBytes(9).toString("base64url") } });
    listingId = created.id;
  }

  // position for the map (only recompute when location fields changed)
  if (!prevLoc || prevLoc.address !== address || prevLoc.nearestMrt !== station || prevLoc.district !== district) {
    const pos = await locate(address, station, district);
    if (pos) {
      const a = approximate(pos.lat, pos.lng, listingId);
      await db.listing.update({ where: { id: listingId }, data: { lat: pos.lat, lng: pos.lng, latApprox: a.lat, lngApprox: a.lng } });
    }
  }

  // flatmates: owner (if living there) + free-text descriptions; linked flatmates (via invite) are kept
  const ownerId = (await db.listing.findUniqueOrThrow({ where: { id: listingId }, select: { ownerId: true } })).ownerId;
  await db.listingFlatmate.deleteMany({ where: { listingId, OR: [{ userId: null }, { userId: ownerId }] } });
  if (livesHere) await db.listingFlatmate.create({ data: { listingId, userId: ownerId } });
  for (const r of mateRows) await db.listingFlatmate.create({ data: { listingId, ...r } });

  revalidatePath(`/${locale}/listings/${listingId}`);
  void autoCheckListing(listingId); // re-check after every edit (background)
  redirect(`/${locale}/listings/${listingId}/edit${id ? "?saved=1" : "?created=1"}#photos`);
}

export async function setListingStatus(listingId: string, status: "active" | "paused" | "filled" | "draft") {
  const o = await owned(listingId);
  if (!o) return { error: "forbidden" };
  if (o.l.status === "removed") return { error: "removed" };
  if (status === "active" && o.l.status !== "active" && !(await canPublishListing(o.user.id, o.user.createdAt))) return { error: "limit" };
  // a listing flagged by the scam check stays hidden until a moderator reviewed it
  if (status === "active" && o.l.riskLevel === "high") return { error: "review" };
  await db.listing.update({ where: { id: listingId }, data: { status } });
  if (status === "active") void autoCheckListing(listingId); // background: rules + AI scam check
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteListing(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const id = String(form.get("id"));
  const o = await owned(id);
  if (!o) redirect(`/${locale}/me`);
  const photos = await db.listingPhoto.findMany({ where: { listingId: id } });
  await db.listing.delete({ where: { id } });
  for (const p of photos) await deleteImage(p.url);
  redirect(`/${locale}/me?deleted=1`);
}

export async function deletePhoto(listingId: string, photoId: string) {
  const o = await owned(listingId);
  if (!o) return { error: "forbidden" };
  const p = await db.listingPhoto.findFirst({ where: { id: photoId, listingId } });
  if (p) {
    await db.listingPhoto.delete({ where: { id: p.id } });
    await deleteImage(p.url);
  }
  return { ok: true };
}

export async function reorderPhotos(listingId: string, ids: string[]) {
  const o = await owned(listingId);
  if (!o) return { error: "forbidden" };
  await db.$transaction(ids.map((id, i) => db.listingPhoto.updateMany({ where: { id, listingId }, data: { order: i } })));
  return { ok: true };
}

/** Flatmate joins via invite link: their profile then counts for the compatibility score. */
export async function joinAsFlatmate(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const code = String(form.get("code") ?? "");
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  const l = await db.listing.findUnique({ where: { flatmateInvite: code } });
  if (!l) redirect(`/${locale}`);
  await db.listingFlatmate.upsert({
    where: { listingId_userId: { listingId: l.id, userId: user.id } },
    create: { listingId: l.id, userId: user.id },
    update: {},
  });
  redirect(`/${locale}/listings/${l.id}?joined=1`);
}

export async function leaveAsFlatmate(form: FormData) {
  const locale = String(form.get("locale") ?? "zh-TW");
  const listingId = String(form.get("id"));
  const user = await getUser();
  if (user) await db.listingFlatmate.deleteMany({ where: { listingId, userId: user.id } });
  redirect(`/${locale}/listings/${listingId}`);
}
