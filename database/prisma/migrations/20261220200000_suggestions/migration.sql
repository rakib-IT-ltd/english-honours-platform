-- Reader suggestions ("Suggest an improvement"). Separate from study content on purpose: no row here
-- is ever read by students, and nothing here changes a ContentRevision.

-- CreateEnum
CREATE TYPE "SuggestionStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'IMPLEMENTED');

-- CreateTable
CREATE TABLE "Suggestion" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "sectionId" TEXT,
    "kind" "StudyResourceKind",
    "message" TEXT NOT NULL,
    "contact" TEXT,
    "status" "SuggestionStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Suggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Suggestion_status_createdAt_idx" ON "Suggestion"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Suggestion_bookId_status_idx" ON "Suggestion"("bookId", "status");

-- CreateIndex
CREATE INDEX "Suggestion_sectionId_idx" ON "Suggestion"("sectionId");

-- AddForeignKey
ALTER TABLE "Suggestion" ADD CONSTRAINT "Suggestion_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Suggestion" ADD CONSTRAINT "Suggestion_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "BookSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Suggestion" ADD CONSTRAINT "Suggestion_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The text must really say something, and stays a reasonable size.
ALTER TABLE "Suggestion" ADD CONSTRAINT "Suggestion_message_length_check" CHECK (char_length(btrim("message")) BETWEEN 5 AND 3000);
ALTER TABLE "Suggestion" ADD CONSTRAINT "Suggestion_contact_length_check" CHECK ("contact" IS NULL OR char_length("contact") <= 200);
ALTER TABLE "Suggestion" ADD CONSTRAINT "Suggestion_reviewNote_length_check" CHECK ("reviewNote" IS NULL OR char_length("reviewNote") <= 3000);

-- A decision records who made it and when.
ALTER TABLE "Suggestion" ADD CONSTRAINT "Suggestion_decision_check" CHECK ("status" = 'PENDING' OR ("reviewedAt" IS NOT NULL AND "reviewedById" IS NOT NULL));

-- The audit trail may now record decisions on suggestions.
ALTER TABLE "ContentEvent" DROP CONSTRAINT "ContentEvent_entityType_check";
ALTER TABLE "ContentEvent" ADD CONSTRAINT "ContentEvent_entityType_check" CHECK ("entityType" IN ('REVISION', 'SECTION', 'BOOK', 'COURSE', 'STAFF', 'GRANT', 'SUGGESTION'));
