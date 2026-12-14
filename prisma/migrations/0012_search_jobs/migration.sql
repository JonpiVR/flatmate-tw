-- AlterTable
ALTER TABLE "ExternalListing" ADD COLUMN "summaryEn" TEXT;

-- CreateTable
CREATE TABLE "SearchJob" (
    "id" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "step" TEXT,
    "read" INTEGER NOT NULL DEFAULT 0,
    "saved" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "SearchJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SearchJob_area_createdAt_idx" ON "SearchJob"("area", "createdAt");

-- CreateIndex
CREATE INDEX "SearchJob_status_createdAt_idx" ON "SearchJob"("status", "createdAt");
