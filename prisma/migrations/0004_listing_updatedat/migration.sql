-- Align with schema (updatedAt is set by Prisma)
ALTER TABLE "Listing" ALTER COLUMN "updatedAt" DROP DEFAULT;
