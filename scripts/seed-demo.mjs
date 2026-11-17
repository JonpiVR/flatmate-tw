// Example listings so the site doesn't look empty. They are flagged `demo` (badge "Example", no contact button,
// not in the sitemap). Demo users have emails ending in @demo.flatmate.invalid and can't log in.
//
// Run inside the web container (it has @prisma/client + sharp):
//   docker cp scripts/seed-demo.mjs flatmate-web:/app/seed-demo.mjs
//   docker exec flatmate-web node seed-demo.mjs            # (re)create examples
//   docker exec flatmate-web node seed-demo.mjs --remove   # delete all examples
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const db = new PrismaClient();
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "./data/uploads";
const DOMAIN = "@demo.flatmate.invalid";

// ---------- illustrations ----------
const W = 1600, H = 1200;
function windowSvg(x, y, w, h, p, skyline = true) {
  const b = [];
  if (skyline) {
    let bx = x + 10;
    let i = 0;
    while (bx < x + w - 20) {
      const bw = 40 + ((i * 37) % 50), bh = 60 + ((i * 53) % 140);
      b.push(`<rect x="${bx}" y="${y + h - bh}" width="${bw}" height="${bh}" fill="${p.city}" opacity="0.55"/>`);
      bx += bw + 8;
      i++;
    }
  }
  return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky1}"/><stop offset="1" stop-color="${p.sky2}"/></linearGradient></defs>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#sky)"/>
  <circle cx="${x + w * 0.75}" cy="${y + h * 0.28}" r="${h * 0.09}" fill="#fff7d6" opacity="0.9"/>
  ${b.join("")}
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="22"/>
  <line x1="${x + w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y + h}" stroke="#fff" stroke-width="14"/>
  <rect x="${x - 40}" y="${y - 30}" width="70" height="${h + 60}" rx="14" fill="${p.accent2}" opacity="0.9"/>
  <rect x="${x + w - 30}" y="${y - 30}" width="70" height="${h + 60}" rx="14" fill="${p.accent2}" opacity="0.9"/>`;
}
const plant = (x, y, s, p) => `<g transform="translate(${x} ${y}) scale(${s})">
  <path d="M0 0 C-60 -80 -90 -150 -40 -210 C-20 -140 0 -90 0 0Z" fill="${p.leaf}"/>
  <path d="M0 0 C60 -90 100 -160 50 -230 C25 -150 5 -90 0 0Z" fill="${p.leaf2}"/>
  <path d="M0 0 C-10 -110 0 -190 20 -260 C30 -180 20 -100 0 0Z" fill="${p.leaf}"/>
  <path d="M-55 0 H55 L42 110 H-42Z" fill="${p.pot}"/></g>`;
const floor = (p) => `<rect width="${W}" height="${H}" fill="${p.wall}"/><rect y="${H * 0.72}" width="${W}" height="${H * 0.28}" fill="${p.floor}"/>
  <rect y="${H * 0.72 - 14}" width="${W}" height="14" fill="#fff" opacity="0.6"/>`;

function bedroom(p) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${floor(p)}
  ${windowSvg(980, 170, 440, 420, p)}
  <rect x="300" y="210" width="230" height="170" rx="8" fill="#fff"/><rect x="318" y="228" width="194" height="134" fill="${p.accent1}" opacity="0.75"/>
  <circle cx="380" cy="300" r="34" fill="#fff" opacity="0.7"/>
  <ellipse cx="640" cy="1030" rx="520" ry="70" fill="${p.rug}" opacity="0.8"/>
  <rect x="180" y="560" width="760" height="300" rx="30" fill="${p.wood}"/>
  <rect x="200" y="470" width="720" height="140" rx="40" fill="${p.wood}"/>
  <rect x="215" y="600" width="690" height="200" rx="26" fill="#fafafa"/>
  <rect x="215" y="660" width="690" height="190" rx="26" fill="${p.accent1}"/>
  <rect x="250" y="560" width="200" height="90" rx="40" fill="#fff"/><rect x="480" y="560" width="200" height="90" rx="40" fill="#fff"/>
  <rect x="980" y="700" width="170" height="160" rx="12" fill="${p.wood}"/><rect x="995" y="760" width="140" height="8" fill="#000" opacity="0.15"/>
  <rect x="1045" y="610" width="12" height="90" fill="#444"/><path d="M1000 615 H1100 L1080 545 H1020Z" fill="${p.accent2}"/>
  ${plant(1340, 860, 1, p)}</svg>`;
}
function living(p) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${floor(p)}
  ${windowSvg(150, 170, 520, 440, p)}
  <line x1="1150" y1="0" x2="1150" y2="230" stroke="#333" stroke-width="5"/><path d="M1080 290 H1220 L1185 230 H1115Z" fill="${p.accent2}"/>
  <rect x="1000" y="380" width="460" height="24" fill="${p.wood}"/><rect x="1000" y="250" width="460" height="24" fill="${p.wood}"/>
  ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${1020 + i * 34}" y="${300 + (i % 2) * 12}" width="26" height="${80 - (i % 2) * 12}" fill="${[p.accent1, p.accent2, "#e7e5e4", p.leaf][i % 4]}"/>`).join("")}
  ${plant(1380, 380, 0.55, p)}
  <ellipse cx="800" cy="1050" rx="560" ry="80" fill="${p.rug}" opacity="0.85"/>
  <rect x="380" y="640" width="900" height="240" rx="50" fill="${p.sofa}"/>
  <rect x="330" y="610" width="130" height="300" rx="50" fill="${p.sofa}"/>
  <rect x="1200" y="610" width="130" height="300" rx="50" fill="${p.sofa}"/>
  <rect x="430" y="560" width="390" height="190" rx="40" fill="${p.sofa}"/><rect x="840" y="560" width="390" height="190" rx="40" fill="${p.sofa}"/>
  <rect x="470" y="600" width="140" height="120" rx="30" fill="${p.accent1}"/><rect x="1050" y="600" width="140" height="120" rx="30" fill="${p.accent2}"/>
  <rect x="560" y="930" width="480" height="40" rx="14" fill="${p.wood}"/><rect x="600" y="970" width="16" height="80" fill="${p.wood}"/><rect x="984" y="970" width="16" height="80" fill="${p.wood}"/>
  <circle cx="700" cy="905" r="28" fill="#fff"/><rect x="820" y="880" width="90" height="50" rx="8" fill="${p.accent1}"/></svg>`;
}
function kitchen(p) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${floor(p)}
  ${windowSvg(560, 150, 380, 330, p, false)}
  <rect x="100" y="140" width="380" height="250" rx="10" fill="${p.cabinet}"/><line x1="290" y1="150" x2="290" y2="380" stroke="#000" opacity="0.12" stroke-width="6"/>
  <rect x="1020" y="140" width="300" height="250" rx="10" fill="${p.cabinet}"/>
  <rect x="80" y="560" width="1260" height="40" fill="#e7e5e4"/>
  <rect x="100" y="600" width="1220" height="260" fill="${p.cabinet}"/>
  ${[0, 1, 2, 3].map((i) => `<line x1="${100 + (i + 1) * 244}" y1="610" x2="${100 + (i + 1) * 244}" y2="850" stroke="#000" opacity="0.12" stroke-width="6"/>`).join("")}
  <rect x="640" y="540" width="220" height="30" rx="10" fill="#cbd5e1"/><path d="M745 540 V470 H800" fill="none" stroke="#94a3b8" stroke-width="12"/>
  <rect x="200" y="530" width="200" height="30" rx="6" fill="#57534e"/><rect x="230" y="470" width="140" height="70" rx="16" fill="${p.accent2}"/>
  <rect x="1360" y="300" width="200" height="560" rx="20" fill="#f1f5f9"/><line x1="1360" y1="520" x2="1560" y2="520" stroke="#cbd5e1" stroke-width="6"/>
  <rect x="1380" y="400" width="12" height="80" rx="6" fill="#94a3b8"/>
  ${plant(1000, 540, 0.45, p)}${plant(1120, 540, 0.38, p)}
  <rect x="420" y="980" width="560" height="30" rx="10" fill="${p.wood}"/><rect x="450" y="1010" width="16" height="140" fill="${p.wood}"/><rect x="934" y="1010" width="16" height="140" fill="${p.wood}"/>
  <circle cx="560" cy="960" r="26" fill="#fff"/><circle cx="660" cy="960" r="26" fill="${p.accent1}"/></svg>`;
}

const PALETTES = [
  { wall: "#f5efe6", floor: "#c8a27a", wood: "#8d6e63", accent1: "#f4a261", accent2: "#2a9d8f", rug: "#e9c46a", sofa: "#7c9a92", cabinet: "#e7dccb", sky1: "#9bd2ff", sky2: "#e6f4ff", city: "#5b7fa6", leaf: "#2e7d32", leaf2: "#43a047", pot: "#bc6c25" },
  { wall: "#e8f0ec", floor: "#b08968", wood: "#6d4c41", accent1: "#90be6d", accent2: "#577590", rug: "#f9c74f", sofa: "#577590", cabinet: "#dfe7e2", sky1: "#ffd6a5", sky2: "#fff1e0", city: "#a07a6a", leaf: "#386641", leaf2: "#6a994e", pot: "#e07a5f" },
  { wall: "#fdf0f0", floor: "#d4a373", wood: "#a0785a", accent1: "#e5989b", accent2: "#6d6875", rug: "#ffcdb2", sofa: "#b5838d", cabinet: "#f3e5e5", sky1: "#bde0fe", sky2: "#edf6ff", city: "#7b8fb8", leaf: "#2d6a4f", leaf2: "#52b788", pot: "#9c6644" },
  { wall: "#eef2f7", floor: "#a68a64", wood: "#5e503f", accent1: "#4ea8de", accent2: "#f28482", rug: "#cdb4db", sofa: "#5390d9", cabinet: "#e2e8f0", sky1: "#a2d2ff", sky2: "#f0f8ff", city: "#4a6fa5", leaf: "#1b4332", leaf2: "#40916c", pot: "#bb3e03" },
  { wall: "#fbf6e9", floor: "#9c6644", wood: "#7f5539", accent1: "#ffb703", accent2: "#219ebc", rug: "#8ecae6", sofa: "#e9edc9", cabinet: "#f4ecd8", sky1: "#ffafcc", sky2: "#ffe5ec", city: "#9d6b8a", leaf: "#386641", leaf2: "#a7c957", pot: "#bc4749" },
];

async function saveSvg(svg) {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = randomBytes(12).toString("hex");
  const img = sharp(Buffer.from(svg));
  await writeFile(path.join(UPLOAD_DIR, `${name}.webp`), await img.clone().webp({ quality: 82 }).toBuffer());
  await writeFile(path.join(UPLOAD_DIR, `${name}_t.webp`), await img.clone().resize(480).webp({ quality: 72 }).toBuffer());
  return name;
}

function approximate(lat, lng, seed) {
  const h = createHash("sha256").update(seed).digest();
  const jitter = (b) => (b / 255 - 0.5) * 0.004;
  const round = (v) => Math.round(v / 0.005) * 0.005;
  return { lat: round(lat) + jitter(h[0]), lng: round(lng) + jitter(h[1]) };
}

// ---------- people ----------
const P = (age, occ, school, langs, sleep, clean, cook, guests, noise, wfh, smoking, pets, bio) => ({
  birthYearRange: age, occupation: occ, school, languages: langs, sleepSchedule: sleep, cleanliness: clean,
  cooking: cook, guests, noise, wfh, smoking, pets, bio,
});
const USERS = {
  mei: ["Mei", P("25_29", "UX designer", null, ["zh", "en"], "normal", 4, "often", "sometimes", "quiet", "sometimes", "no", "ok", "我喜歡煮飯和養植物，週末常去山上走走。I love cooking and hiking.")],
  kai: ["Kai", P("25_29", "Software engineer", null, ["zh", "en"], "late", 3, "sometimes", "rarely", "quiet", "often", "no", "ok", "工程師，晚上比較晚睡，但很安靜。")],
  lena: ["Lena", P("20_24", "Master student", "NTU", ["en", "de", "zh"], "normal", 4, "often", "sometimes", "moderate", "sometimes", "no", "ok", "Exchange student from Germany, learning Mandarin. Happy to cook together!")],
  yuting: ["Yu-Ting 雨婷", P("20_24", "Student", "NTNU", ["zh", "en"], "early", 5, "sometimes", "rarely", "quiet", "never", "no", "no", "師大英語系，早睡早起，喜歡乾淨的環境。")],
  daniel: ["Daniel", P("30_34", "Product manager", null, ["en", "zh", "es"], "normal", 4, "sometimes", "often", "lively", "often", "no", "have", "From Spain, 3 years in Taipei. I have a very chill cat called Mochi.")],
  hsin: ["Hsin 欣", P("25_29", "Nurse", null, ["zh", "nan"], "early", 4, "often", "rarely", "quiet", "never", "no", "ok", "在醫院輪班，作息規律，休假喜歡烘焙。")],
  sophie: ["Sophie", P("20_24", "Exchange student", "NCCU", ["en", "fr"], "late", 3, "rarely", "often", "lively", "sometimes", "outside", "ok", "French student at NCCU, love night markets and meeting new people.")],
  wei: ["Wei 偉", P("20_24", "Student", "NCCU", ["zh"], "late", 3, "rarely", "sometimes", "moderate", "sometimes", "no", "ok", "政大資管系，喜歡打籃球和打電動。")],
  ami: ["Ami", P("25_29", "Illustrator", null, ["ja", "zh", "en"], "late", 4, "often", "sometimes", "quiet", "often", "no", "have", "日本人插畫家，在家工作，養了一隻兔子。")],
  jason: ["Jason", P("30_34", "Hardware engineer", null, ["zh", "en"], "normal", 4, "sometimes", "rarely", "quiet", "sometimes", "no", "ok", "內湖科技園區上班，平日規律，週末騎腳踏車。")],
  ting: ["Ting 婷", P("20_24", "Student", "Tamkang University", ["zh", "en"], "normal", 3, "sometimes", "sometimes", "moderate", "never", "no", "ok", "淡江大學大三，喜歡看海和拍照。")],
  marco: ["Marco", P("25_29", "Chef", null, ["en", "zh"], "late", 4, "often", "sometimes", "moderate", "never", "no", "ok", "Italian chef working in Zhongshan. I cook for my flatmates way too often.")],
};

const day = 864e5;
const LISTINGS = [
  { owner: "mei", mates: ["kai"], notes: [], title: "公館採光雅房｜走路 5 分鐘到台大", station: "gongguan", district: "daan", lat: 25.01473, lng: 121.53435,
    rent: 11500, deposit: 23000, util: "含水費、網路；電費依電表", kwh: 5, ping: 5.5, avail: 10, minStay: 6, furnished: true, count: 2,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge"], langs: ["zh", "en"], gender: "any", reg: true, tax: false, sub: true, contract: "separate",
    desc: "三房兩廳的老公寓，房間朝南、採光很好，有書桌、衣櫃和單人床。\n\n我們兩個都在上班（設計師＋工程師），平日安靜，週末偶爾一起煮飯。附近有公館夜市、水源市場，騎車到台大三分鐘。\n\nNice and bright room near NTU. We both work, quiet on weekdays, sometimes cook together on weekends. English is fine!" },
  { owner: "lena", mates: ["yuting"], notes: ["Jo, 23, MA student from Canada"], title: "International flatshare near NTNU – English & 中文", station: "guting", district: "zhongzheng", lat: 25.02672, lng: 121.52272,
    rent: 12500, deposit: 25000, util: "NT$800/month for water, gas & internet", kwh: 4.5, ping: 6, avail: 20, minStay: 5, furnished: true, count: 3,
    spaces: ["kitchen", "living_room", "washing_machine", "balcony"], langs: ["en", "zh", "de"], gender: "any", reg: false, tax: false, sub: false, contract: "sublet_consent",
    desc: "We're three students (Germany, Taiwan, Canada) looking for a fourth flatmate. The room has a big window, a desk and a double bed.\n\nWe speak English at home but love practising Mandarin. 7 min walk to NTNU, 3 min to Guting MRT.\n\n房東同意轉租，有書面同意書可以看。歡迎想練英文的台灣朋友！" },
  { owner: "daniel", mates: [], notes: ["Mochi 🐱 (very chill cat)"], title: "Bright room in Xinyi with balcony – young professionals", station: "xinyi-anhe", district: "daan", lat: 25.03316, lng: 121.55267,
    rent: 16000, deposit: 32000, util: "Internet included, electricity by meter", kwh: 5.5, ping: 7, avail: 30, minStay: 12, furnished: true, count: 1,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge", "balcony"], langs: ["en", "zh", "es"], gender: "any", reg: true, tax: true, sub: true, contract: "separate",
    desc: "Renovated 2-bedroom apartment, 5 min from Xinyi Anhe MRT. Your room has its own small balcony and a big wardrobe.\n\nI work in product, mostly from home 2–3 days a week. I have a cat (Mochi) who sleeps 20 hours a day.\n\n可入籍、可報稅、可申請租金補貼，直接和房東簽約。" },
  { owner: "sophie", mates: ["wei"], notes: ["Andy, 21, NCCU student"], title: "政大學生合租｜4 人公寓，月租不到一萬", station: "taipei-zoo", district: "wenshan", lat: 24.99832, lng: 121.57945,
    rent: 8500, deposit: 17000, util: "水電均分，約每月 NT$600", kwh: null, ping: 4.5, avail: 5, minStay: 6, furnished: true, count: 3,
    spaces: ["kitchen", "living_room", "washing_machine"], langs: ["zh", "en", "fr"], gender: "any", reg: false, tax: false, sub: false, contract: "unclear",
    desc: "離政大騎車 5 分鐘，動物園站走路 8 分鐘。四房一廳，大家都是政大學生，氣氛很熱鬧。\n\nWe're a mix of Taiwanese and international students – lively, but we respect quiet hours after midnight.\n\n契約狀況還在和房東確認中，看房時可以一起討論。" },
  { owner: "hsin", mates: [], notes: ["Ruby, 27, accountant"], title: "永和頂溪｜限女生，安靜乾淨的家", station: "dingxi", district: "yonghe", lat: 25.0136, lng: 121.51547,
    rent: 9000, deposit: 18000, util: "含水費和網路", kwh: 4, ping: 5, avail: 14, minStay: 12, furnished: true, count: 2,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge", "balcony"], langs: ["zh", "nan"], gender: "female", reg: true, tax: true, sub: true, contract: "separate",
    desc: "頂溪站走路 4 分鐘，電梯大樓，管理員 24 小時。我們兩個都是上班族，作息規律，很重視整潔。\n\n房間有對外窗、雙人床、書桌。附近有樂華夜市、永和豆漿。希望找一位同樣愛乾淨、生活規律的女生。" },
  { owner: "marco", mates: ["ami"], notes: [], title: "Creative home in Zhongshan – chef & illustrator", station: "shuanglian", district: "zhongshan", lat: 25.05763, lng: 121.5207,
    rent: 14000, deposit: 28000, util: "NT$1,000/month all inclusive", kwh: null, ping: 6, avail: 21, minStay: 6, furnished: true, count: 2,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge", "rooftop"], langs: ["en", "ja", "zh"], gender: "any", reg: false, tax: false, sub: true, contract: "sublet_consent",
    desc: "Old apartment full of plants, art and good food, near Shuanglian MRT and the Zhongshan café area. Rooftop access for summer evenings.\n\nAmi works from home and has a bunny; I'm a chef and come home late. We're looking for someone friendly who doesn't mind the smell of fresh pasta.\n\n房東書面同意轉租。" },
  { owner: "jason", mates: [], notes: ["Ken, 31, firmware engineer"], title: "內湖科學園區旁｜工程師合租，安靜好睡", station: "xihu", district: "neihu", lat: 25.08219, lng: 121.56732,
    rent: 11000, deposit: 22000, util: "電費每度 4.5，水費網路含", kwh: 4.5, ping: 6, avail: 7, minStay: 12, furnished: false, count: 2,
    spaces: ["kitchen", "living_room", "washing_machine", "fridge"], langs: ["zh", "en"], gender: "any", reg: true, tax: true, sub: true, contract: "separate",
    desc: "西湖站走路 3 分鐘，到內科騎車 10 分鐘。三房兩廳電梯大樓，有機車停車位（另計）。\n\n我們兩個都是工程師，平日規律、很安靜，週末會去騎車或爬山。房間無家具，可以自己布置。" },
  { owner: "ting", mates: [], notes: ["Hao, 21, Tamkang student", "Nina, 22, Tamkang student"], title: "淡水看海雅房｜淡江學生合租", station: "tamsui", district: "tamsui", lat: 25.16777, lng: 121.44557,
    rent: 7500, deposit: 15000, util: "水電網路均分", kwh: null, ping: 4, avail: 3, minStay: 6, furnished: true, count: 3,
    spaces: ["kitchen", "living_room", "washing_machine", "balcony"], langs: ["zh", "en"], gender: "any", reg: false, tax: false, sub: false, contract: "separate",
    desc: "從陽台可以看到淡水河和觀音山！離淡江大學公車 10 分鐘，捷運淡水站走路 12 分鐘。\n\n我們三個都是淡江大三學生，個性好相處，偶爾會一起去老街吃東西。" },
  { owner: "kai", mates: ["mei"], notes: [], title: "台電大樓站｜小雅房，適合學生", station: "taipower-building", district: "daan", lat: 25.02067, lng: 121.52821,
    rent: 9800, deposit: 19600, util: "含水費網路", kwh: 5, ping: 4, avail: 45, minStay: 6, furnished: true, count: 2,
    spaces: ["kitchen", "washing_machine", "fridge"], langs: ["zh", "en"], gender: "any", reg: true, tax: false, sub: true, contract: "separate",
    desc: "師大、台大都很近，台電大樓站走路 2 分鐘。房間比較小但很溫馨，有書桌和衣櫃。\n\n（同一個家，另一間房）適合想要安靜讀書的學生。" },
  { owner: "yuting", mates: ["lena"], notes: [], title: "東門・永康街｜溫馨三房，學生與上班族", station: "dongmen", district: "zhongzheng", lat: 25.03384, lng: 121.52926,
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
    const p = PALETTES[i % PALETTES.length];
    const created = new Date(Date.now() - (i * 7 + 3) * 3600e3);
    const l = await db.listing.create({
      data: {
        ownerId: ids[L.owner], demo: true, status: "active", createdAt: created,
        title: L.title, description: L.desc, rent: L.rent, deposit: L.deposit, utilitiesNote: L.util, electricityPerKwh: L.kwh, sizePing: L.ping,
        availableFrom: new Date(Date.now() + L.avail * day), minStayMonths: L.minStay, furnished: L.furnished,
        district: L.district, nearestMrt: L.station, flatmateCount: L.count, sharedSpaces: L.spaces, languages: L.langs,
        householdGender: L.gender, canRegister: L.reg, canTaxDeclare: L.tax, canSubsidy: L.sub, contractType: L.contract,
        lat: L.lat, lng: L.lng, flatmateInvite: randomBytes(9).toString("base64url"),
      },
    });
    const a = approximate(L.lat, L.lng, l.id);
    await db.listing.update({ where: { id: l.id }, data: { latApprox: a.lat, lngApprox: a.lng } });
    const rooms = [bedroom(p), living(p), kitchen(p)];
    for (const [order, svg] of rooms.entries()) await db.listingPhoto.create({ data: { listingId: l.id, url: await saveSvg(svg), order } });
    await db.listingFlatmate.create({ data: { listingId: l.id, userId: ids[L.owner] } });
    for (const m of L.mates) await db.listingFlatmate.create({ data: { listingId: l.id, userId: ids[m] } });
    for (const n of L.notes) await db.listingFlatmate.create({ data: { listingId: l.id, description: n } });
    console.log(`+ ${L.title}`);
    i++;
  }
}

const pv = process.argv.indexOf("--preview");
if (pv > 0) {
  // write sample illustrations as PNG to the given folder, no database access
  const dir = process.argv[pv + 1];
  for (const [i, p] of PALETTES.entries())
    for (const [n, f] of [["bed", bedroom], ["living", living], ["kitchen", kitchen]])
      await sharp(Buffer.from(f(p))).resize(800).png().toFile(path.join(dir, `${i}-${n}.png`));
} else {
  await removeAll();
  if (!process.argv.includes("--remove")) await create();
}
await db.$disconnect();
