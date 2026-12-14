-- CreateTable
CREATE TABLE "ExternalListing" (
    "id" TEXT NOT NULL,
    "poolId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceBoard" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "sourceAuthor" TEXT,
    "postedAt" TEXT,
    "title" TEXT NOT NULL,
    "titleEn" TEXT,
    "postText" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "city" TEXT,
    "districtRaw" TEXT,
    "district" TEXT,
    "latApprox" DOUBLE PRECISION,
    "lngApprox" DOUBLE PRECISION,
    "kind" TEXT,
    "rentMin" INTEGER,
    "rentMax" INTEGER,
    "depositMonths" INTEGER,
    "sizePing" DECIMAL(5,1),
    "floor" TEXT,
    "minStay" TEXT,
    "utilities" TEXT,
    "equipment" TEXT[],
    "genderRule" TEXT,
    "petsAllowed" BOOLEAN,
    "smokingAllowed" BOOLEAN,
    "cookingAllowed" BOOLEAN,
    "lifestyle" JSONB,
    "unknown" TEXT[],
    "evidence" JSONB NOT NULL,
    "contact" JSONB,
    "photos" JSONB,
    "extractedBy" TEXT NOT NULL,
    "checkStatus" TEXT NOT NULL,
    "checkIssues" TEXT[],
    "checkWarnings" TEXT[],
    "duplicates" JSONB,
    "gone" BOOLEAN NOT NULL DEFAULT false,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalListing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExternalListing_poolId_key" ON "ExternalListing"("poolId");

-- CreateIndex
CREATE UNIQUE INDEX "ExternalListing_sourceUrl_key" ON "ExternalListing"("sourceUrl");

-- CreateIndex
CREATE INDEX "ExternalListing_district_rentMin_idx" ON "ExternalListing"("district", "rentMin");

-- CreateIndex
CREATE INDEX "ExternalListing_checkStatus_gone_idx" ON "ExternalListing"("checkStatus", "gone");

-- CreateIndex
CREATE INDEX "ExternalListing_fetchedAt_idx" ON "ExternalListing"("fetchedAt");

