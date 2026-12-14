// Turns real rooms the explorer agents found (ExternalListing, checker passed) into the site's demo listings,
// replacing the invented examples from seed-demo.mjs. Each one is labelled "From PTT", links to the original post,
// can't be contacted through Flatmate, and shows only a short excerpt (reference use), never the exact address.
//
// Run where @prisma/client and sharp work for the platform, e.g. inside the web container:
//   docker cp scripts/explorer/publish-demo.mjs flatmate-web:/app/publish-demo.mjs
//   docker exec -e PHOTO_ROOT=/explorer/photos flatmate-web node publish-demo.mjs [--max 200]
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const db = new PrismaClient();
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "./data/uploads";
const PHOTO_ROOT = process.env.PHOTO_ROOT ?? "./data/explorer/photos";
const DOMAIN = "@demo.flatmate.invalid";
const max = Number(process.argv[process.argv.indexOf("--max") + 1]) || 200;

const ZH = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 半: 0.5 };
function months(s) {
  if (!s) return null;
  const m = s.match(/([\d.]+|[一二兩三四五六七八九十半])\s*(年|個?月)/);
  if (!m) return null;
  const n = ZH[m[1]] ?? Number(m[1]);
  return Math.round(m[2] === "年" ? n * 12 : n) || null;
}

function approximate(lat, lng, seed) {
  const h = createHash("sha256").update(seed).digest();
  const jitter = (b) => (b / 255 - 0.5) * 0.004;
  const round = (v) => Math.round(v / 0.005) * 0.005;
  return { lat: round(lat) + jitter(h[0]), lng: round(lng) + jitter(h[1]) };
}

async function savePhoto(file) {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = randomBytes(12).toString("hex");
  const img = sharp(await readFile(file)).rotate();
  await writeFile(path.join(UPLOAD_DIR, `${name}.webp`), await img.clone().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer());
  await writeFile(path.join(UPLOAD_DIR, `${name}_t.webp`), await img.clone().resize(480, 480, { fit: "inside" }).webp({ quality: 72 }).toBuffer());
  return name;
}

function description(r) {
  const lines = [
    r.kind && `類型 Type：${r.kind}`,
    r.rentMin && `租金 Rent：NT$${r.rentMin.toLocaleString()}${r.rentMax && r.rentMax !== r.rentMin ? `–${r.rentMax.toLocaleString()}` : ""}`,
    r.depositMonths && `押金 Deposit：${r.depositMonths} 個月 / months`,
    r.sizePing && `坪數 Size：${r.sizePing} 坪 / ping`,
    r.minStay && `最短租期 Min. stay：${r.minStay}`,
    r.utilities && `費用 Included：${r.utilities}`,
    r.equipment.length && `設備 Equipment：${r.equipment.join("、")}`,
  ].filter(Boolean);
  const excerpt = r.postText.replace(/\s+/g, " ").trim().slice(0, 280);
  return `${lines.join("\n")}\n\n「${excerpt}…」\n\n— 摘自 PTT ${r.sourceBoard ?? ""} 原文，詳見下方連結。Excerpt from the original PTT post, see the link.`;
}

// 1. remove every demo user (the invented examples and an earlier run of this script) and their photos
const old = await db.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
const oldPhotos = await db.listingPhoto.findMany({ where: { listing: { ownerId: { in: old.map((u) => u.id) } } } });
await db.user.deleteMany({ where: { id: { in: old.map((u) => u.id) } } });
for (const p of oldPhotos) for (const f of [`${p.url}.webp`, `${p.url}_t.webp`]) await unlink(path.join(UPLOAD_DIR, f)).catch(() => {});
console.log(`removed ${old.length} demo users and their listings`);

// 2. one owner account for all of them; it cannot log in (invalid domain) and is never contacted
const owner = await db.user.create({ data: { email: `ptt-explorer${DOMAIN}`, name: "PTT 租屋板 (via Flatmate agents)", consentAt: new Date(), locale: "zh-TW" } });

const rooms = await db.externalListing.findMany({
  where: { gone: false, checkStatus: { in: ["pass", "pass_on_retry"] }, rentMin: { not: null } },
  orderBy: { fetchedAt: "desc" },
  take: max,
});
let n = 0, withPhotos = 0;
for (const r of rooms) {
  const pics = Array.isArray(r.photos) ? r.photos : [];
  const album = pics.find((p) => p.link)?.link ?? null;
  const l = await db.listing.create({
    data: {
      ownerId: owner.id, demo: true, status: "active",
      sourceUrl: r.sourceUrl, sourceSite: "PTT", sourceAlbum: album,
      title: r.title.slice(0, 120), description: description(r),
      rent: r.rentMin, deposit: r.depositMonths ? r.depositMonths * r.rentMin : null, utilitiesNote: r.utilities?.slice(0, 200) ?? null,
      sizePing: r.sizePing, availableFrom: new Date(), minStayMonths: months(r.minStay),
      furnished: r.equipment.some((e) => /床|衣櫃|書桌/.test(e)),
      district: r.district ?? `${r.city ?? ""}|${r.districtRaw ?? ""}`,
      householdGender: r.genderRule ?? null,
      languages: [], sharedSpaces: [], flatmateCount: 1, contractType: "unclear",
      createdAt: r.fetchedAt,
    },
  });
  if (r.latApprox && r.lngApprox) {
    const a = approximate(r.latApprox, r.lngApprox, l.id); // district centre, jittered: never the real address
    await db.listing.update({ where: { id: l.id }, data: { latApprox: a.lat, lngApprox: a.lng } });
  }
  const dir = path.join(PHOTO_ROOT, r.poolId);
  const files = (await readdir(dir).catch(() => [])).filter((f) => /\.(jpe?g|png|webp)$/.test(f)).sort().slice(0, 6);
  for (const [order, f] of files.entries()) {
    try { await db.listingPhoto.create({ data: { listingId: l.id, url: await savePhoto(path.join(dir, f)), order } }); } catch {}
  }
  if (files.length) withPhotos++;
  n++;
}
console.log(`published ${n} real rooms as demo listings (${withPhotos} with photos)`);
await db.$disconnect();
