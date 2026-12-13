import "server-only";
import path from "node:path";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import exifr from "exifr";
import { db } from "./db";
import { UPLOAD_DIR } from "./config";
import { chatJson, AI_ENABLED, type ContentPart } from "./ai";

// Photo checks for the scam detector:
// 1) reused photo – perceptual hash (dHash) compared with every photo on Flatmate (copied listings use the same photos)
// 2) camera data – EXIF from the original file (photos downloaded from the internet or screenshots usually have none)
// 3) AI vision – real room photo vs. stock/marketing/3D render/AI-generated, watermarks of other sites, text in screenshots

export type PhotoFinding = {
  index: number;
  reusedIn: { id: string; title: string }[];
  camera: string | null; // e.g. "Apple iPhone 13, 2026-11-02"
  kind: string | null; // AI: real_photo | stock | render | ai_generated | screenshot | other
  watermark: string | null;
  text: string | null; // text read from a screenshot
  note: string | null;
};

/** 64-bit difference hash: robust to resizing and recompression. */
async function dHash(buf: Buffer): Promise<bigint> {
  const px = await sharp(buf).rotate().grayscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  let h = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h = (h << 1n) | (px[y * 9 + x] > px[y * 9 + x + 1] ? 1n : 0n);
  return h;
}
const hamming = (a: bigint, b: bigint) => { let x = a ^ b, n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n; };

const cache = new Map<string, bigint | null>(); // photo url -> hash (photos never change, so caching is safe)

async function readPhoto(url: string): Promise<Buffer | null> {
  const m = url.match(/^\/api\/img\/([a-f0-9]{24})\.webp$/);
  try {
    if (m) return await readFile(path.join(UPLOAD_DIR, `${m[1]}_t.webp`)).catch(() => readFile(path.join(UPLOAD_DIR, `${m[1]}.webp`)));
    if (url.startsWith("/") && !url.includes("..")) return await readFile(path.join(process.cwd(), "public", url));
  } catch {}
  return null;
}

async function photoHashes(excludeListingId?: string) {
  const photos = await db.listingPhoto.findMany({
    where: { listing: { status: { in: ["active", "paused", "filled"] } }, ...(excludeListingId ? { listingId: { not: excludeListingId } } : {}) },
    select: { url: true, listing: { select: { id: true, title: true } } },
    take: 3000,
  });
  const out: { hash: bigint; listing: { id: string; title: string } }[] = [];
  for (const p of photos) {
    if (!cache.has(p.url)) {
      const buf = await readPhoto(p.url);
      cache.set(p.url, buf ? await dHash(buf).catch(() => null) : null);
    }
    const h = cache.get(p.url);
    if (h != null) out.push({ hash: h, listing: p.listing });
  }
  return out;
}

/** Finds other listings that use (almost) the same photo. */
export async function findReused(buf: Buffer, excludeListingId?: string) {
  const h = await dHash(buf);
  const all = await photoHashes(excludeListingId);
  const hits = new Map<string, string>();
  for (const p of all) if (hamming(h, p.hash) <= 6) hits.set(p.listing.id, p.listing.title);
  return [...hits].map(([id, title]) => ({ id, title })).slice(0, 5);
}

async function cameraInfo(buf: Buffer) {
  try {
    const e = await exifr.parse(buf, ["Make", "Model", "DateTimeOriginal", "Software"]);
    if (!e?.Make && !e?.Model) return null;
    const date = e.DateTimeOriginal instanceof Date ? e.DateTimeOriginal.toISOString().slice(0, 10) : null;
    return [e.Make, e.Model].filter(Boolean).join(" ") + (date ? `, ${date}` : "");
  } catch {
    return null;
  }
}

type VisionAnswer = { images?: { index?: number; kind?: string; watermark?: string; text?: string; note?: string }[] };

async function vision(bufs: Buffer[], locale: string): Promise<VisionAnswer | null> {
  if (!AI_ENABLED || !bufs.length) return null;
  const parts: ContentPart[] = [{ type: "text", text: `There are ${bufs.length} image(s), numbered from 0 in the order given.` }];
  for (const b of bufs) {
    const small = await sharp(b).rotate().resize(768, 768, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
    parts.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${small.toString("base64")}` } });
  }
  const lang = locale === "en" ? "English" : "Traditional Chinese (繁體中文)";
  return chatJson<VisionAnswer>(
    `You check photos from rental listings in Taiwan for signs of a scam.
For each image decide "kind": "real_photo" (an ordinary phone photo of a real room), "stock" (professional/marketing photo, hotel or showroom look), "render" (3D render), "ai_generated", "screenshot" (screenshot of a post, chat or website), or "other".
Report any watermark or logo of another website or agency (e.g. 591, 好房網, an agency name) in "watermark".
If it is a screenshot, copy the important text (max 600 characters, original language) into "text".
"note": one short sentence in ${lang} on anything suspicious (or empty). Be careful: only say ai_generated when there are clear signs.
Answer as JSON: {"images": [{"index": 0, "kind": "...", "watermark": "", "text": "", "note": ""}]}`,
    parts,
    { timeoutMs: 90_000, retries: 1 },
  );
}

export async function checkPhotos(bufs: Buffer[], locale: string, excludeListingId?: string): Promise<{ findings: PhotoFinding[]; usedVision: boolean }> {
  const [ai, reused, cams] = await Promise.all([
    vision(bufs, locale).catch(() => null),
    Promise.all(bufs.map((b) => findReused(b, excludeListingId).catch(() => []))),
    Promise.all(bufs.map((b) => cameraInfo(b))),
  ]);
  const str = (s: unknown, max: number) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null);
  const findings = bufs.map((_, i) => {
    const v = ai?.images?.find((x) => x.index === i) ?? ai?.images?.[i];
    return { index: i, reusedIn: reused[i], camera: cams[i], kind: str(v?.kind, 20), watermark: str(v?.watermark, 80), text: str(v?.text, 800), note: str(v?.note, 300) };
  });
  return { findings, usedVision: !!ai };
}

/** Photos of a listing on Flatmate that also appear in other listings (used by the automatic check). */
export async function reusedListingPhotos(listingId: string) {
  const photos = await db.listingPhoto.findMany({ where: { listingId }, select: { url: true }, take: 8 });
  const hits = new Map<string, string>();
  for (const p of photos) {
    const buf = await readPhoto(p.url);
    if (!buf) continue;
    for (const r of await findReused(buf, listingId).catch(() => [])) hits.set(r.id, r.title);
  }
  return [...hits].map(([id, title]) => ({ id, title }));
}
