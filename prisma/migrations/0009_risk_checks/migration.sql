-- Automatic scam / fake-profile checks
ALTER TABLE "User" ADD COLUMN "riskLevel" TEXT, ADD COLUMN "riskReasons" JSONB, ADD COLUMN "riskCheckedAt" TIMESTAMP(3);
ALTER TABLE "Listing" ADD COLUMN "riskLevel" TEXT, ADD COLUMN "riskScore" INTEGER, ADD COLUMN "riskReasons" JSONB, ADD COLUMN "riskCheckedAt" TIMESTAMP(3);
