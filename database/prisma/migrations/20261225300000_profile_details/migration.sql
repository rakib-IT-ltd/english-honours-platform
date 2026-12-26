-- Profile details a student may add (all optional) and a private profile photo.
ALTER TABLE "User"
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "rollNumber" TEXT,
  ADD COLUMN "registrationNumber" TEXT,
  ADD COLUMN "sessionLabel" TEXT,
  ADD COLUMN "collegeName" TEXT;

CREATE TABLE "ProfilePhoto" (
    "userId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfilePhoto_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "ProfilePhoto" ADD CONSTRAINT "ProfilePhoto_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProfilePhoto" ADD CONSTRAINT "ProfilePhoto_mimeType_check"
  CHECK ("mimeType" IN ('image/jpeg', 'image/png', 'image/webp'));
