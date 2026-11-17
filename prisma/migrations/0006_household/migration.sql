-- WG-Gesucht-style household info
ALTER TABLE "Profile" ADD COLUMN "gender" TEXT;
ALTER TABLE "ListingFlatmate" ADD COLUMN "gender" TEXT, ADD COLUMN "age" INTEGER;
ALTER TABLE "Listing" ADD COLUMN "seekingAgeMin" INTEGER, ADD COLUMN "seekingAgeMax" INTEGER;
