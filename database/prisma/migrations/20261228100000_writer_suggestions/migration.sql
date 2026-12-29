-- Reader suggestions about writer profiles. Separate from the profiles on purpose: no row here is
-- ever read by readers, and nothing here changes a profile.

-- CreateTable
CREATE TABLE "WriterSuggestion" (
    "id" TEXT NOT NULL,
    "writerId" TEXT NOT NULL,
    "workId" TEXT,
    "sectionKey" TEXT,
    "message" TEXT NOT NULL,
    "contact" TEXT,
    "status" "SuggestionStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WriterSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WriterSuggestion_status_createdAt_idx" ON "WriterSuggestion"("status", "createdAt");

-- CreateIndex
CREATE INDEX "WriterSuggestion_writerId_status_idx" ON "WriterSuggestion"("writerId", "status");

-- CreateIndex
CREATE INDEX "WriterSuggestion_workId_idx" ON "WriterSuggestion"("workId");

-- AddForeignKey
ALTER TABLE "WriterSuggestion" ADD CONSTRAINT "WriterSuggestion_writerId_fkey" FOREIGN KEY ("writerId") REFERENCES "Writer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WriterSuggestion" ADD CONSTRAINT "WriterSuggestion_workId_fkey" FOREIGN KEY ("workId") REFERENCES "WriterWork"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WriterSuggestion" ADD CONSTRAINT "WriterSuggestion_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules the database itself keeps
ALTER TABLE "WriterSuggestion" ADD CONSTRAINT "WriterSuggestion_message_length_check" CHECK (char_length(btrim("message")) BETWEEN 5 AND 3000);
ALTER TABLE "WriterSuggestion" ADD CONSTRAINT "WriterSuggestion_contact_length_check" CHECK ("contact" IS NULL OR char_length("contact") <= 200);
ALTER TABLE "WriterSuggestion" ADD CONSTRAINT "WriterSuggestion_reviewNote_length_check" CHECK ("reviewNote" IS NULL OR char_length("reviewNote") <= 3000);
ALTER TABLE "WriterSuggestion" ADD CONSTRAINT "WriterSuggestion_decision_check" CHECK ("status" = 'PENDING' OR ("reviewedAt" IS NOT NULL AND "reviewedById" IS NOT NULL));
