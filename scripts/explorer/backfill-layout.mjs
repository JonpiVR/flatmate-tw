// Adds the apartment layout (bedrooms / living rooms / bathrooms) to rooms saved before the fetcher read it.
//   node scripts/explorer/backfill-layout.mjs           shows what it would change
//   node scripts/explorer/backfill-layout.mjs --write   saves it
// Reads only our stored copy of each post (title + postText): PTT is not contacted.
// Uses the same rule reader and the same check as new rooms: the count must stand right before 房 / 廳 / 衛 in the post.
import { PrismaClient } from "@prisma/client";
import { findLayout, quoteHasCount } from "./layout.mjs";

try { process.loadEnvFile?.(); } catch {}

const write = process.argv.includes("--write");
const db = new PrismaClient();
const rows = await db.externalListing.findMany({
  where: { bedrooms: null },
  select: { id: true, title: true, postText: true, evidence: true, unknown: true },
});

let found = 0;
for (const r of rows) {
  const lay = findLayout(`${r.title}\n${r.postText}`);
  if (!lay) continue;
  const fields = Object.fromEntries(
    ["bedrooms", "livingRooms", "bathrooms"].filter((k) => lay[k] != null && quoteHasCount(lay.evidence, lay[k], k)).map((k) => [k, lay[k]]),
  );
  if (fields.bedrooms == null) continue;
  found++;
  console.log(`${r.id}  ${lay.evidence}  -> ${JSON.stringify(fields)}`);
  if (!write) continue;
  const evidence = { ...(r.evidence ?? {}), ...Object.fromEntries(Object.keys(fields).map((k) => [k, lay.evidence])) };
  await db.externalListing.update({
    where: { id: r.id },
    data: { ...fields, evidence, unknown: r.unknown.filter((u) => !(u in fields)) },
  });
}
console.log(`${found} of ${rows.length} rooms without a layout have one in the post${write ? ": saved" : " (dry run, add --write to save)"}`);
await db.$disconnect();
