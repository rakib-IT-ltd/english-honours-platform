-- Pictures inserted into study text by the Owner (stored as bytes; small files only).
CREATE TABLE "StudyImage" (
    "id" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudyImage_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "StudyImage" ADD CONSTRAINT "StudyImage_mimeType_check"
  CHECK ("mimeType" IN ('image/jpeg', 'image/png', 'image/webp'));
