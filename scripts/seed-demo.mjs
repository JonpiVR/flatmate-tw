// Example listings so the site doesn't look empty. They are flagged `demo` (badge "Example", no contact button,
// not in the sitemap). Demo users have emails ending in @demo.flatmate.invalid and can't log in.
//
// Run inside the web container (it has @prisma/client + sharp):
//   docker cp scripts/seed-demo.mjs flatmate-web:/app/seed-demo.mjs
//   docker cp scripts/demo-photos flatmate-web:/app/demo-photos
//   docker exec flatmate-web node seed-demo.mjs            # (re)create examples
//   docker exec flatmate-web node seed-demo.mjs --remove   # delete all examples
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const db = new PrismaClient();
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "./data/uploads";
const DOMAIN = "@demo.flatmate.invalid";

// ---------- photos (CC0, see demo-photos/CREDITS.md) ----------
const PHOTO_DIR = process.env.PHOTO_DIR ?? path.join(path.dirname(new URL(import.meta.url).pathname), "demo-photos");

async function savePhoto(file) {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = randomBytes(12).toString("hex");
  const img = sharp(await readFile(path.join(PHOTO_DIR, file))).rotate();
  await writeFile(path.join(UPLOAD_DIR, `${name}.webp`), await img.clone().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer());
  await writeFile(path.join(UPLOAD_DIR, `${name}_t.webp`), await img.clone().resize(480, 480, { fit: "inside" }).webp({ quality: 72 }).toBuffer());
  return name;
}

function approximate(lat, lng, seed) {
  const h = createHash("sha256").update(seed).digest();
  const jitter = (b) => (b / 255 - 0.5) * 0.004;
  const round = (v) => Math.round(v / 0.005) * 0.005;
  return { lat: round(lat) + jitter(h[0]), lng: round(lng) + jitter(h[1]) };
}

// ---------- people ----------
const P = (gender, age, occ, school, langs, sleep, clean, cook, guests, noise, wfh, smoking, pets, bio) => ({
  gender, birthYearRange: age, occupation: occ, school, languages: langs, sleepSchedule: sleep, cleanliness: clean,
  cooking: cook, guests, noise, wfh, smoking, pets, bio,
});
const USERS = {
  mei: ["Mei", P("female", "25_29", "UX designer", null, ["zh", "en"], "normal", 4, "often", "sometimes", "quiet", "sometimes", "no", "ok", "我喜歡煮飯和養植物，週末常去山上走走。I love cooking and hiking.")],
  kai: ["Kai", P("male", "25_29", "Software engineer", null, ["zh", "en"], "late", 3, "sometimes", "rarely", "quiet", "often", "no", "ok", "工程師，晚上比較晚睡，但很安靜。")],
  lena: ["Lena", P("female", "20_24", "Master student", "NTU", ["en", "de", "zh"], "normal", 4, "often", "sometimes", "moderate", "sometimes", "no", "ok", "Exchange student from Germany, learning Mandarin. Happy to cook together!")],
  yuting: ["Yu-Ting 雨婷", P("female", "20_24", "Student", "NTNU", ["zh", "en"], "early", 5, "sometimes", "rarely", "quiet", "never", "no", "no", "師大英語系，早睡早起，喜歡乾淨的環境。")],
  daniel: ["Daniel", P("male", "30_34", "Product manager", null, ["en", "zh", "es"], "normal", 4, "sometimes", "often", "lively", "often", "no", "have", "From Spain, 3 years in Taipei. I have a very chill cat called Mochi.")],
  hsin: ["Hsin 欣", P("female", "25_29", "Nurse", null, ["zh", "nan"], "early", 4, "often", "rarely", "quiet", "never", "no", "ok", "在醫院輪班，作息規律，休假喜歡烘焙。")],
  sophie: ["Sophie", P("female", "20_24", "Exchange student", "NCCU", ["en", "fr"], "late", 3, "rarely", "often", "lively", "sometimes", "outside", "ok", "French student at NCCU, love night markets and meeting new people.")],
  wei: ["Wei 偉", P("male", "20_24", "Student", "NCCU", ["zh"], "late", 3, "rarely", "sometimes", "moderate", "sometimes", "no", "ok", "政大資管系，喜歡打籃球和打電動。")],
  ami: ["Ami", P("female", "25_29", "Illustrator", null, ["ja", "zh", "en"], "late", 4, "often", "sometimes", "quiet", "often", "no", "have", "日本人插畫家，在家工作，養了一隻兔子。")],
  jason: ["Jason", P("male", "30_34", "Hardware engineer", null, ["zh", "en"], "normal", 4, "sometimes", "rarely", "quiet", "sometimes", "no", "ok", "內湖科技園區上班，平日規律，週末騎腳踏車。")],
  ting: ["Ting 婷", P("female", "20_24", "Student", "Tamkang University", ["zh", "en"], "normal", 3, "sometimes", "sometimes", "moderate", "never", "no", "ok", "淡江大學大三，喜歡看海和拍照。")],
  marco: ["Marco", P("male", "25_29", "Chef", null, ["en", "zh"], "late", 4, "often", "sometimes", "moderate", "never", "no", "ok", "Italian chef working in Zhongshan. I cook for my flatmates way too often.")],
};

const day = 864e5;
const LISTINGS = [
  { owner: "mei", mates: ["kai"], notes: [], seek: [20, 32], title: "公館採光雅房｜走路 5 分鐘到台大", station: "gongguan", district: "daan", lat: 25.01473, lng: 121.53435,
    rent: 11500, deposit: 23000, util: "含水費、網路；電費依電表", kwh: 5, ping: 5.5, avail: 10, minStay: 6, furnished: true, count: 2,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge"], langs: ["zh", "en"], gender: "any", reg: true, tax: false, sub: true, contract: "separate",
    desc: "三房兩廳的老公寓，房間朝南、採光很好，有書桌、衣櫃和單人床。\n\n我們兩個都在上班（設計師＋工程師），平日安靜，週末偶爾一起煮飯。附近有公館夜市、水源市場，騎車到台大三分鐘。\n\nNice and bright room near NTU. We both work, quiet on weekdays, sometimes cook together on weekends. English is fine!" },
  { owner: "lena", mates: ["yuting"], notes: [{ g: "male", age: 23, note: "Jo – MA student from Canada" }], seek: [20, 30], title: "International flatshare near NTNU – English & 中文", station: "guting", district: "zhongzheng", lat: 25.02672, lng: 121.52272,
    rent: 12500, deposit: 25000, util: "NT$800/month for water, gas & internet", kwh: 4.5, ping: 6, avail: 20, minStay: 5, furnished: true, count: 3,
    spaces: ["kitchen", "living_room", "washing_machine", "balcony"], langs: ["en", "zh", "de"], gender: "any", reg: false, tax: false, sub: false, contract: "sublet_consent",
    desc: "We're three students (Germany, Taiwan, Canada) looking for a fourth flatmate. The room has a big window, a desk and a double bed.\n\nWe speak English at home but love practising Mandarin. 7 min walk to NTNU, 3 min to Guting MRT.\n\n房東同意轉租，有書面同意書可以看。歡迎想練英文的台灣朋友！" },
  { owner: "daniel", mates: [], notes: [], seek: [24, 38], title: "Bright room in Xinyi with balcony – young professionals", station: "xinyi-anhe", district: "daan", lat: 25.03316, lng: 121.55267,
    rent: 16000, deposit: 32000, util: "Internet included, electricity by meter", kwh: 5.5, ping: 7, avail: 30, minStay: 12, furnished: true, count: 1,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge", "balcony"], langs: ["en", "zh", "es"], gender: "any", reg: true, tax: true, sub: true, contract: "separate",
    desc: "Renovated 2-bedroom apartment, 5 min from Xinyi Anhe MRT. Your room has its own small balcony and a big wardrobe.\n\nI work in product, mostly from home 2–3 days a week. I have a cat (Mochi) who sleeps 20 hours a day.\n\n可入籍、可報稅、可申請租金補貼，直接和房東簽約。" },
  { owner: "sophie", mates: ["wei"], notes: [{ g: "male", age: 21, note: "Andy – NCCU student, plays guitar" }], seek: [18, 26], title: "政大學生合租｜4 人公寓，月租不到一萬", station: "taipei-zoo", district: "wenshan", lat: 24.99832, lng: 121.57945,
    rent: 8500, deposit: 17000, util: "水電均分，約每月 NT$600", kwh: null, ping: 4.5, avail: 5, minStay: 6, furnished: true, count: 3,
    spaces: ["kitchen", "living_room", "washing_machine"], langs: ["zh", "en", "fr"], gender: "any", reg: false, tax: false, sub: false, contract: "unclear",
    desc: "離政大騎車 5 分鐘，動物園站走路 8 分鐘。四房一廳，大家都是政大學生，氣氛很熱鬧。\n\nWe're a mix of Taiwanese and international students – lively, but we respect quiet hours after midnight.\n\n契約狀況還在和房東確認中，看房時可以一起討論。" },
  { owner: "hsin", mates: [], notes: [{ g: "female", age: 27, note: "Ruby – accountant, loves yoga" }], seek: [22, 35], title: "永和頂溪｜限女生，安靜乾淨的家", station: "dingxi", district: "yonghe", lat: 25.0136, lng: 121.51547,
    rent: 9000, deposit: 18000, util: "含水費和網路", kwh: 4, ping: 5, avail: 14, minStay: 12, furnished: true, count: 2,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge", "balcony"], langs: ["zh", "nan"], gender: "female", reg: true, tax: true, sub: true, contract: "separate",
    desc: "頂溪站走路 4 分鐘，電梯大樓，管理員 24 小時。我們兩個都是上班族，作息規律，很重視整潔。\n\n房間有對外窗、雙人床、書桌。附近有樂華夜市、永和豆漿。希望找一位同樣愛乾淨、生活規律的女生。" },
  { owner: "marco", mates: ["ami"], notes: [], seek: [22, 40], title: "Creative home in Zhongshan – chef & illustrator", station: "shuanglian", district: "zhongshan", lat: 25.05763, lng: 121.5207,
    rent: 14000, deposit: 28000, util: "NT$1,000/month all inclusive", kwh: null, ping: 6, avail: 21, minStay: 6, furnished: true, count: 2,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge", "rooftop"], langs: ["en", "ja", "zh"], gender: "any", reg: false, tax: false, sub: true, contract: "sublet_consent",
    desc: "Old apartment full of plants, art and good food, near Shuanglian MRT and the Zhongshan café area. Rooftop access for summer evenings.\n\nAmi works from home and has a bunny; I'm a chef and come home late. We're looking for someone friendly who doesn't mind the smell of fresh pasta.\n\n房東書面同意轉租。" },
  { owner: "jason", mates: [], notes: [{ g: "male", age: 31, note: "Ken – firmware engineer" }], seek: [24, 40], title: "內湖科學園區旁｜工程師合租，安靜好睡", station: "xihu", district: "neihu", lat: 25.08219, lng: 121.56732,
    rent: 11000, deposit: 22000, util: "電費每度 4.5，水費網路含", kwh: 4.5, ping: 6, avail: 7, minStay: 12, furnished: false, count: 2,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge"], langs: ["zh", "en"], gender: "any", reg: true, tax: true, sub: true, contract: "separate",
    desc: "西湖站走路 3 分鐘，到內科騎車 10 分鐘。三房兩廳電梯大樓，有機車停車位（另計）。\n\n我們兩個都是工程師，平日規律、很安靜，週末會去騎車或爬山。房間無家具，可以自己布置。" },
  { owner: "ting", mates: [], notes: [{ g: "male", age: 21, note: "Hao – Tamkang student" }, { g: "female", age: 22, note: "Nina – Tamkang student" }], seek: [18, 25], title: "淡水看海雅房｜淡江學生合租", station: "tamsui", district: "tamsui", lat: 25.16777, lng: 121.44557,
    rent: 7500, deposit: 15000, util: "水電網路均分", kwh: null, ping: 4, avail: 3, minStay: 6, furnished: true, count: 3,
    spaces: ["kitchen", "living_room", "washing_machine", "balcony"], langs: ["zh", "en"], gender: "any", reg: false, tax: false, sub: false, contract: "separate",
    desc: "從陽台可以看到淡水河和觀音山！離淡江大學公車 10 分鐘，捷運淡水站走路 12 分鐘。\n\n我們三個都是淡江大三學生，個性好相處，偶爾會一起去老街吃東西。" },
  { owner: "kai", mates: ["mei"], notes: [], seek: [18, 28], title: "台電大樓站｜小雅房，適合學生", station: "taipower-building", district: "daan", lat: 25.02067, lng: 121.52821,
    rent: 9800, deposit: 19600, util: "含水費網路", kwh: 5, ping: 4, avail: 45, minStay: 6, furnished: true, count: 2,
    spaces: ["kitchen", "washing_machine", "fridge"], langs: ["zh", "en"], gender: "any", reg: true, tax: false, sub: true, contract: "separate",
    desc: "師大、台大都很近，台電大樓站走路 2 分鐘。房間比較小但很溫馨，有書桌和衣櫃。\n\n（同一個家，另一間房）適合想要安靜讀書的學生。" },
  { owner: "yuting", mates: ["lena"], notes: [], seek: [20, 30], title: "東門・永康街｜溫馨三房，學生與上班族", station: "dongmen", district: "zhongzheng", lat: 25.03384, lng: 121.52926,
    rent: 13500, deposit: 27000, util: "電費每度 5 元，其餘均分", kwh: 5, ping: 5.5, avail: 25, minStay: 6, furnished: true, count: 2,
    spaces: ["kitchen", "living_room", "washing_machine", "balcony"], langs: ["zh", "en"], gender: "female", reg: false, tax: true, sub: false, contract: "separate",
    desc: "東門站走路 3 分鐘，旁邊就是永康街，吃的超多。公寓四樓（無電梯），客廳很大、有陽台。\n\n目前住一位師大學生和一位德國交換生，希望找一位女生室友。" },
];

async function removeAll() {
  const users = await db.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const photos = await db.listingPhoto.findMany({ where: { listing: { ownerId: { in: users.map((u) => u.id) } } } });
  await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
  for (const p of photos) for (const f of [`${p.url}.webp`, `${p.url}_t.webp`]) await unlink(path.join(UPLOAD_DIR, f)).catch(() => {});
  console.log(`removed ${users.length} demo users, ${photos.length} photos`);
}

async function create() {
  const ids = {};
  const now = new Date();
  for (const [key, [name, profile]] of Object.entries(USERS)) {
    const u = await db.user.create({
      data: { email: `${key}${DOMAIN}`, name, consentAt: now, locale: "zh-TW", verifiedEduEmail: !!profile.school, profile: { create: profile } },
    });
    ids[key] = u.id;
  }
  let i = 0;
  for (const L of LISTINGS) {
    const created = new Date(Date.now() - (i * 7 + 3) * 3600e3);
    const l = await db.listing.create({
      data: {
        ownerId: ids[L.owner], demo: true, status: "active", createdAt: created,
        title: L.title, description: L.desc, rent: L.rent, deposit: L.deposit, utilitiesNote: L.util, electricityPerKwh: L.kwh, sizePing: L.ping,
        availableFrom: new Date(Date.now() + L.avail * day), minStayMonths: L.minStay, furnished: L.furnished,
        district: L.district, nearestMrt: L.station, flatmateCount: L.count, sharedSpaces: L.spaces, languages: L.langs,
        householdGender: L.gender, seekingAgeMin: L.seek[0], seekingAgeMax: L.seek[1], canRegister: L.reg, canTaxDeclare: L.tax, canSubsidy: L.sub, contractType: L.contract,
        lat: L.lat, lng: L.lng, flatmateInvite: randomBytes(9).toString("base64url"),
      },
    });
    const a = approximate(L.lat, L.lng, l.id);
    await db.listing.update({ where: { id: l.id }, data: { latApprox: a.lat, lngApprox: a.lng } });
    const files = (await readdir(PHOTO_DIR)).filter((f) => f.startsWith(`${String(i).padStart(2, "0")}-`) && f.endsWith(".jpg")).sort();
    for (const [order, f] of files.entries()) await db.listingPhoto.create({ data: { listingId: l.id, url: await savePhoto(f), order } });
    await db.listingFlatmate.create({ data: { listingId: l.id, userId: ids[L.owner] } });
    for (const m of L.mates) await db.listingFlatmate.create({ data: { listingId: l.id, userId: ids[m] } });
    for (const n of L.notes) await db.listingFlatmate.create({ data: { listingId: l.id, description: n.note, gender: n.g, age: n.age } });
    console.log(`+ ${L.title}`);
    i++;
  }
}

await removeAll();
if (!process.argv.includes("--remove")) await create();
await db.$disconnect();
