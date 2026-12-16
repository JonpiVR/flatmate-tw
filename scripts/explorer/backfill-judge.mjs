// Adds the judge step (offer type, seats per bedroom) to rooms saved before it existed.
//   node scripts/explorer/backfill-judge.mjs           shows what it would change
//   node scripts/explorer/backfill-judge.mjs --write   saves it
// Reads only our stored copy of each post (title + postText): PTT is not contacted.
import { PrismaClient } from "@prisma/client";
import { judge } from "./judge.mjs";

try { process.loadEnvFile?.(); } catch {}

const write = process.argv.includes("--write");
const db = new PrismaClient();
const rows = await db.externalListing.findMany({
  where: { offerType: null },
  select: { id: true, title: true, kind: true, bedrooms: true, postText: true },
});

const count = {};
for (const r of rows) {
  const j = judge(r, r.postText);
  count[j.offerType ?? "unknown"] = (count[j.offerType ?? "unknown"] ?? 0) + 1;
  if (!j.offerType) continue;
  console.log(`${r.id}  ${j.offerType}${j.seatsTotal ? `, ${j.seatsTotal} seats` : ""}  「${j.offerQuote}」`);
  if (write) await db.externalListing.update({ where: { id: r.id }, data: { ...j, roomSeats: j.roomSeats ?? undefined } });
}
console.log(`${rows.length} rooms without an offer type: ${JSON.stringify(count)}${write ? " – saved" : " (dry run, add --write to save)"}`);
await db.$disconnect();
