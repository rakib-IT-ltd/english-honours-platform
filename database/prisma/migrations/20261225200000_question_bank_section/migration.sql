-- Questions & Answers belong to the whole book, not to a reading section: every book gets one special
-- "question bank" section, and the existing questions are moved into it (in their old order).
ALTER TABLE "BookSection" ADD COLUMN "isQuestionBank" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "BookSection_one_question_bank" ON "BookSection"("bookId") WHERE "isQuestionBank";

INSERT INTO "BookSection"
  ("id", "bookId", "sequence", "titleEn", "titleBn", "publicationStatus", "isSample", "isQuestionBank",
   "contentUpdatedAt", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, b."id", COALESCE(MAX(s."sequence"), 0) + 1, 'Questions & Answers',
       'প্রশ্ন ও উত্তর', 'PUBLISHED', false, true, now(), now(), now()
FROM "Book" b
LEFT JOIN "BookSection" s ON s."bookId" = b."id"
GROUP BY b."id";

WITH ranked AS (
  SELECT i."id" AS item_id, qb."id" AS bank_id,
         ROW_NUMBER() OVER (PARTITION BY s."bookId" ORDER BY s."sequence", i."sequence") AS n
  FROM "StudyItem" i
  JOIN "BookSection" s ON s."id" = i."sectionId" AND NOT s."isQuestionBank"
  JOIN "BookSection" qb ON qb."bookId" = s."bookId" AND qb."isQuestionBank"
  WHERE i."kind" = 'QUESTION_ANSWER'
)
UPDATE "StudyItem" i
SET "sectionId" = ranked.bank_id, "sequence" = ranked.n, "contentUpdatedAt" = now()
FROM ranked
WHERE i."id" = ranked.item_id;

-- Students' devices must notice the move: every section is marked as changed.
UPDATE "BookSection" SET "contentUpdatedAt" = now();
