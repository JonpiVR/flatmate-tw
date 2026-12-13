-- Photo verification (selfie + pose check)
ALTER TABLE "User" ADD COLUMN "verifiedPhotoAt" TIMESTAMP(3);
