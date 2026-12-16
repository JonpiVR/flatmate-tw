-- AlterTable
ALTER TABLE "ExternalListing" ADD COLUMN     "offerQuote" TEXT,
ADD COLUMN     "offerType" TEXT,
ADD COLUMN     "roomSeats" JSONB,
ADD COLUMN     "seatsTotal" INTEGER;

-- CreateIndex
CREATE INDEX "ExternalListing_offerType_gone_idx" ON "ExternalListing"("offerType", "gone");
