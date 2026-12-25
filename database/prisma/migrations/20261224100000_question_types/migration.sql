-- Question types for the Questions & Answers resource: brief, short and broad questions are shown as
-- three groups. Existing questions keep a null type (shown together until the Owner sorts them).
CREATE TYPE "QuestionType" AS ENUM ('BRIEF', 'SHORT', 'BROAD');

ALTER TABLE "StudyItem" ADD COLUMN "questionType" "QuestionType";

-- Only a question can have a question type.
ALTER TABLE "StudyItem"
  ADD CONSTRAINT "StudyItem_questionType_kind_check"
  CHECK ("questionType" IS NULL OR "kind" = 'QUESTION_ANSWER');
