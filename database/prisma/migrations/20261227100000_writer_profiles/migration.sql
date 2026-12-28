-- Writer Profiles (ADR 0011): writers, their 15 profile sections, pictures with source and licence
-- records, works, timelines, references and practice questions. Nothing existing is changed except
-- that the audit log accepts the new entity type 'WRITER'.

-- CreateEnum
CREATE TYPE "WriterStatus" AS ENUM ('DRAFT', 'PUBLISHED');
CREATE TYPE "LiteraryPeriod" AS ENUM ('OLD_ENGLISH', 'MIDDLE_ENGLISH', 'RENAISSANCE', 'SEVENTEENTH_CENTURY', 'RESTORATION', 'AUGUSTAN', 'ROMANTIC', 'VICTORIAN', 'MODERN', 'CONTEMPORARY');
CREATE TYPE "WriterCategory" AS ENUM ('POET', 'DRAMATIST', 'NOVELIST', 'ESSAYIST', 'SHORT_STORY_WRITER', 'LITERARY_CRITIC');
CREATE TYPE "WorkGenre" AS ENUM ('TRAGEDY', 'COMEDY', 'HISTORY', 'ROMANCE', 'POETRY', 'NOVEL', 'SHORT_STORY', 'ESSAY', 'PLAY', 'CRITICISM', 'OTHER');
CREATE TYPE "DateCertainty" AS ENUM ('ESTABLISHED', 'APPROXIMATE', 'TRADITIONAL', 'DISPUTED');
CREATE TYPE "ExamQuestionType" AS ENUM ('SHORT', 'DESCRIPTIVE', 'ANALYTICAL');
CREATE TYPE "WriterImageRole" AS ENUM ('PORTRAIT', 'PLACE', 'MANUSCRIPT', 'EDITION', 'OBJECT', 'DOCUMENT', 'MEMORIAL', 'OTHER');

-- CreateTable
CREATE TABLE "Writer" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "sortName" TEXT NOT NULL,
    "birthYear" INTEGER,
    "deathYear" INTEGER,
    "birthLabel" TEXT,
    "deathLabel" TEXT,
    "nationality" TEXT NOT NULL,
    "occupation" TEXT NOT NULL,
    "intro" TEXT NOT NULL,
    "periods" "LiteraryPeriod"[] DEFAULT ARRAY[]::"LiteraryPeriod"[],
    "categories" "WriterCategory"[] DEFAULT ARRAY[]::"WriterCategory"[],
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "status" "WriterStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Writer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WriterSection" (
    "id" TEXT NOT NULL,
    "writerId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "html" TEXT,
    "text" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WriterSection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WriterImage" (
    "id" TEXT NOT NULL,
    "writerId" TEXT NOT NULL,
    "imageId" TEXT NOT NULL,
    "role" "WriterImageRole" NOT NULL,
    "sectionKey" TEXT,
    "inGallery" BOOLEAN NOT NULL DEFAULT true,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "caption" TEXT NOT NULL,
    "explanation" TEXT,
    "connection" TEXT,
    "altText" TEXT,
    "sourceName" TEXT,
    "sourceUrl" TEXT,
    "creator" TEXT,
    "licence" TEXT,
    "licenceUrl" TEXT,
    "licenceVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WriterImage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WriterWork" (
    "id" TEXT NOT NULL,
    "writerId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "genre" "WorkGenre" NOT NULL,
    "publicationInfo" TEXT,
    "yearSort" INTEGER,
    "certainty" "DateCertainty" NOT NULL DEFAULT 'ESTABLISHED',
    "summary" TEXT,
    "bookId" TEXT,
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "status" "WriterStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WriterWork_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WriterWorkSection" (
    "id" TEXT NOT NULL,
    "workId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "html" TEXT,
    "text" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WriterWorkSection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WriterTimelineEvent" (
    "id" TEXT NOT NULL,
    "writerId" TEXT NOT NULL,
    "yearLabel" TEXT NOT NULL,
    "sortYear" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "certainty" "DateCertainty" NOT NULL DEFAULT 'ESTABLISHED',
    "sequence" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WriterTimelineEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WriterReference" (
    "id" TEXT NOT NULL,
    "writerId" TEXT NOT NULL,
    "citation" TEXT NOT NULL,
    "url" TEXT,
    "sequence" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WriterReference_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WriterExamQuestion" (
    "id" TEXT NOT NULL,
    "writerId" TEXT NOT NULL,
    "type" "ExamQuestionType" NOT NULL,
    "question" TEXT NOT NULL,
    "answerNotes" TEXT,
    "sourceVerified" BOOLEAN NOT NULL DEFAULT false,
    "sourceNote" TEXT,
    "sequence" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WriterExamQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Writer_slug_key" ON "Writer"("slug");
CREATE INDEX "Writer_status_sortName_idx" ON "Writer"("status", "sortName");
CREATE INDEX "Writer_status_publishedAt_idx" ON "Writer"("status", "publishedAt");
CREATE UNIQUE INDEX "WriterSection_writerId_key_key" ON "WriterSection"("writerId", "key");
CREATE UNIQUE INDEX "WriterImage_writerId_imageId_key" ON "WriterImage"("writerId", "imageId");
CREATE INDEX "WriterImage_writerId_sequence_idx" ON "WriterImage"("writerId", "sequence");
CREATE UNIQUE INDEX "WriterWork_writerId_slug_key" ON "WriterWork"("writerId", "slug");
CREATE UNIQUE INDEX "WriterWork_writerId_title_key" ON "WriterWork"("writerId", "title");
CREATE INDEX "WriterWork_writerId_genre_sequence_idx" ON "WriterWork"("writerId", "genre", "sequence");
CREATE UNIQUE INDEX "WriterWorkSection_workId_key_key" ON "WriterWorkSection"("workId", "key");
CREATE INDEX "WriterTimelineEvent_writerId_sortYear_sequence_idx" ON "WriterTimelineEvent"("writerId", "sortYear", "sequence");
CREATE INDEX "WriterReference_writerId_sequence_idx" ON "WriterReference"("writerId", "sequence");
CREATE INDEX "WriterExamQuestion_writerId_type_sequence_idx" ON "WriterExamQuestion"("writerId", "type", "sequence");

-- AddForeignKey
ALTER TABLE "WriterSection" ADD CONSTRAINT "WriterSection_writerId_fkey" FOREIGN KEY ("writerId") REFERENCES "Writer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WriterImage" ADD CONSTRAINT "WriterImage_writerId_fkey" FOREIGN KEY ("writerId") REFERENCES "Writer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WriterImage" ADD CONSTRAINT "WriterImage_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "StudyImage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WriterWork" ADD CONSTRAINT "WriterWork_writerId_fkey" FOREIGN KEY ("writerId") REFERENCES "Writer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WriterWork" ADD CONSTRAINT "WriterWork_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "WriterWorkSection" ADD CONSTRAINT "WriterWorkSection_workId_fkey" FOREIGN KEY ("workId") REFERENCES "WriterWork"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WriterTimelineEvent" ADD CONSTRAINT "WriterTimelineEvent_writerId_fkey" FOREIGN KEY ("writerId") REFERENCES "Writer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WriterReference" ADD CONSTRAINT "WriterReference_writerId_fkey" FOREIGN KEY ("writerId") REFERENCES "Writer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WriterExamQuestion" ADD CONSTRAINT "WriterExamQuestion_writerId_fkey" FOREIGN KEY ("writerId") REFERENCES "Writer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rules the database itself keeps (Prisma cannot express them).
ALTER TABLE "WriterSection" ADD CONSTRAINT "WriterSection_key_check"
  CHECK ("key" IN ('introduction', 'early-life', 'education', 'personal-life', 'historical-background', 'literary-career', 'major-works', 'writing-style', 'themes', 'philosophy', 'contributions', 'influences', 'critical-reception', 'legacy', 'exam-notes'));
ALTER TABLE "WriterWorkSection" ADD CONSTRAINT "WriterWorkSection_key_check"
  CHECK ("key" IN ('introduction', 'background', 'summary', 'characters', 'themes', 'style', 'analysis', 'significance', 'related-materials'));
ALTER TABLE "WriterImage" ADD CONSTRAINT "WriterImage_sectionKey_check"
  CHECK ("sectionKey" IS NULL OR "sectionKey" IN ('introduction', 'early-life', 'education', 'personal-life', 'historical-background', 'literary-career', 'major-works', 'writing-style', 'themes', 'philosophy', 'contributions', 'influences', 'critical-reception', 'legacy', 'exam-notes'));
-- a picture can only be marked "licence verified" when its record is complete
ALTER TABLE "WriterImage" ADD CONSTRAINT "WriterImage_verified_complete_check"
  CHECK (NOT "licenceVerified" OR (
    length(btrim(coalesce("altText", ''))) > 0 AND
    length(btrim(coalesce("sourceName", ''))) > 0 AND
    length(btrim(coalesce("licence", ''))) > 0));
-- at most one main picture per writer
CREATE UNIQUE INDEX "WriterImage_one_primary_idx" ON "WriterImage"("writerId") WHERE "isPrimary";
ALTER TABLE "Writer" ADD CONSTRAINT "Writer_slug_check" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "WriterWork" ADD CONSTRAINT "WriterWork_slug_check" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
-- a published writer is always complete enough to show
ALTER TABLE "Writer" ADD CONSTRAINT "Writer_published_check"
  CHECK ("status" <> 'PUBLISHED' OR ("publishedAt" IS NOT NULL AND cardinality("periods") > 0 AND cardinality("categories") > 0));

-- The audit log accepts writer events.
ALTER TABLE "ContentEvent" DROP CONSTRAINT "ContentEvent_entityType_check";
ALTER TABLE "ContentEvent" ADD CONSTRAINT "ContentEvent_entityType_check" CHECK ("entityType" IN ('REVISION', 'SECTION', 'BOOK', 'COURSE', 'STAFF', 'GRANT', 'SUGGESTION', 'WRITER'));
