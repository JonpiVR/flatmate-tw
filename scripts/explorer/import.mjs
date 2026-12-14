// Saves the whole explorer pool (from run.mjs) into the website database (ExternalListing).
//   node scripts/explorer/import.mjs
// Upserts by poolId, marks rooms the fuse step merged away, never stores the exact address.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { toRow } from "./save.mjs";

try { process.loadEnvFile?.(); } catch {}

const pool = JSON.parse(readFileSync(join(process.cwd(), "data", "explorer", "pool.json"), "utf8"));
const db = new PrismaClient();
let saved = 0;

for (const l of pool.listings) {
  const data = toRow(l);
  // address is deliberately left out (CLAUDE.md: exact addresses are never public)
  await db.externalListing.upsert({ where: { poolId: l.id }, create: { poolId: l.id, ...data }, update: data });
  saved++;
}
// rooms the fuse step dropped as duplicates of another one
const dropped = (pool.merged ?? []).map((m) => m.dropped);
const removed = dropped.length ? (await db.externalListing.deleteMany({ where: { poolId: { in: dropped } } })).count : 0;
console.log(`import: ${saved} saved, ${removed} duplicates removed`);
await db.$disconnect();
