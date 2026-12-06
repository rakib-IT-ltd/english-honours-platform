-- Academic CMS, phase 1 (ADR 0008/0009, docs/CMS_AND_BILINGUAL_PLAN.md): roles, content revisions,
-- the audit trail and staff assignments.
--
-- EXPAND ONLY: nothing is dropped, renamed or rewritten. The text columns on "StudyItem" stay and keep
-- working, so the currently running API continues to serve students while this migration is applied.
-- The text students see is read from "ContentRevision" (PUBLISHED rows) by the new API code.
--
-- Existing study content is copied into revisions (section 6 below): an item of a PUBLISHED section
-- becomes a PUBLISHED version 1, an item of any other section becomes a DRAFT version 1. Nothing is
-- invented: a language side is copied only where the staging columns hold text or a note, the
-- publication date before the CMS existed is not known and is left empty, and a reviewer name is
-- recorded only where the owner himself published (The American Scholar, reviewer "Md Rakib").
--
-- Rules Prisma cannot express are added by hand below: CHECK constraints, partial unique indexes,
-- the append-only trigger and the import-sync function.

-- 1. Roles. (The new enum values are not used inside this migration.)
ALTER TYPE "UserRole" ADD VALUE 'OWNER';
ALTER TYPE "UserRole" ADD VALUE 'EDITOR';

-- 2. Enums
CREATE TYPE "RevisionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'REJECTED', 'SUPERSEDED', 'WITHDRAWN');
CREATE TYPE "RevisionOrigin" AS ENUM ('HUMAN', 'IMPORT', 'AI_DRAFT');

-- 3. New columns on existing tables
ALTER TABLE "User"
  ADD COLUMN "contentLanguage" TEXT NOT NULL DEFAULT 'en',
  ADD COLUMN "disabledAt" TIMESTAMP(3);
ALTER TABLE "User" ADD CONSTRAINT "User_contentLanguage_check" CHECK ("contentLanguage" IN ('en', 'bn'));

ALTER TABLE "BookSection" ADD COLUMN "contentUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "StudyItem"
  ADD COLUMN "supportsItemId" TEXT,
  ADD COLUMN "archivedAt" TIMESTAMP(3),
  ADD COLUMN "contentUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Existing rows: "changed at" starts as their last update, not as the migration time.
UPDATE "BookSection" SET "contentUpdatedAt" = "updatedAt";
UPDATE "StudyItem" SET "contentUpdatedAt" = "updatedAt";

CREATE INDEX "StudyItem_supportsItemId_idx" ON "StudyItem"("supportsItemId");
ALTER TABLE "StudyItem" ADD CONSTRAINT "StudyItem_supportsItemId_fkey"
  FOREIGN KEY ("supportsItemId") REFERENCES "StudyItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 4. New tables
CREATE TABLE "ContentRevision" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "text" TEXT,
    "note" TEXT,
    "status" "RevisionStatus" NOT NULL DEFAULT 'DRAFT',
    "origin" "RevisionOrigin" NOT NULL DEFAULT 'HUMAN',
    "authorId" TEXT,
    "lastEditedById" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewerName" TEXT,
    "reviewComment" TEXT,
    "basedOnRevisionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentRevision_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContentEvent" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "actorId" TEXT,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffGrant" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'EDITOR',
    "grantedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "StaffGrant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffScope" (
    "id" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "bookId" TEXT,

    CONSTRAINT "StaffScope_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE UNIQUE INDEX "ContentRevision_itemId_language_versionNumber_key" ON "ContentRevision"("itemId", "language", "versionNumber");
CREATE INDEX "ContentRevision_itemId_language_status_idx" ON "ContentRevision"("itemId", "language", "status");
CREATE INDEX "ContentRevision_status_submittedAt_idx" ON "ContentRevision"("status", "submittedAt");
CREATE INDEX "ContentEvent_entityType_entityId_createdAt_idx" ON "ContentEvent"("entityType", "entityId", "createdAt");
CREATE INDEX "ContentEvent_actorId_idx" ON "ContentEvent"("actorId");
CREATE INDEX "StaffGrant_userId_idx" ON "StaffGrant"("userId");
CREATE INDEX "StaffScope_grantId_idx" ON "StaffScope"("grantId");
CREATE INDEX "StaffScope_courseId_idx" ON "StaffScope"("courseId");

-- Foreign keys
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "StudyItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_lastEditedById_fkey" FOREIGN KEY ("lastEditedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_basedOnRevisionId_fkey" FOREIGN KEY ("basedOnRevisionId") REFERENCES "ContentRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ContentEvent" ADD CONSTRAINT "ContentEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffGrant" ADD CONSTRAINT "StaffGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffGrant" ADD CONSTRAINT "StaffGrant_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StaffScope" ADD CONSTRAINT "StaffScope_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "StaffGrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffScope" ADD CONSTRAINT "StaffScope_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffScope" ADD CONSTRAINT "StaffScope_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. Manual additions (Prisma cannot express these and ignores them when diffing)
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_language_check" CHECK ("language" IN ('en', 'bn'));
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_version_check" CHECK ("versionNumber" >= 1);
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_content_check" CHECK ("text" IS NOT NULL OR "note" IS NOT NULL);
ALTER TABLE "ContentEvent" ADD CONSTRAINT "ContentEvent_entityType_check" CHECK ("entityType" IN ('REVISION', 'SECTION', 'BOOK', 'COURSE', 'STAFF', 'GRANT'));
ALTER TABLE "StaffGrant" ADD CONSTRAINT "StaffGrant_role_check" CHECK ("role" = 'EDITOR');

-- One live version per unit and language: a second PUBLISHED row is impossible, not merely unlikely.
CREATE UNIQUE INDEX "ContentRevision_one_published_key" ON "ContentRevision"("itemId", "language") WHERE "status" = 'PUBLISHED';
-- One working copy per unit and language, from first draft until it is published or discarded.
CREATE UNIQUE INDEX "ContentRevision_one_open_key" ON "ContentRevision"("itemId", "language")
  WHERE "status" IN ('DRAFT', 'SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REJECTED');
-- An invitation e-mail (stored lower-case by the application) has at most one active grant.
CREATE UNIQUE INDEX "StaffGrant_active_email_key" ON "StaffGrant"("email") WHERE "revokedAt" IS NULL;
-- An editor is assigned a course (or one book of it) once.
CREATE UNIQUE INDEX "StaffScope_course_key" ON "StaffScope"("grantId", "courseId") WHERE "bookId" IS NULL;
CREATE UNIQUE INDEX "StaffScope_book_key" ON "StaffScope"("grantId", "courseId", "bookId") WHERE "bookId" IS NOT NULL;

-- 6. Copy the existing study content into revisions (see the header for the rules).
INSERT INTO "ContentRevision"
  ("id", "itemId", "language", "versionNumber", "text", "note", "status", "origin", "reviewerName", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, i."id", l."language", 1, l."text", l."note",
       CASE WHEN s."publicationStatus" = 'PUBLISHED' THEN 'PUBLISHED' ELSE 'DRAFT' END::"RevisionStatus",
       'IMPORT'::"RevisionOrigin",
       CASE WHEN s."publicationStatus" = 'PUBLISHED' AND s."id" LIKE 'american-scholar-s%' THEN 'Md Rakib' END,
       i."createdAt", i."updatedAt"
FROM "StudyItem" i
JOIN "BookSection" s ON s."id" = i."sectionId"
CROSS JOIN LATERAL (VALUES ('en', i."textEn", i."noteEn"), ('bn', i."textBn", i."noteBn")) AS l("language", "text", "note")
WHERE l."text" IS NOT NULL OR l."note" IS NOT NULL;

INSERT INTO "ContentEvent" ("id", "entityType", "entityId", "action", "toStatus", "comment")
SELECT gen_random_uuid()::text, 'REVISION', r."id", 'IMPORTED', r."status"::text,
       'Copied from the study content that existed before the CMS (migration 20261203100000_cms_revisions)'
FROM "ContentRevision" r;

-- 7. The audit trail is append-only: the database itself refuses to change or remove an event.
CREATE FUNCTION "ehp_content_event_append_only"() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  RAISE EXCEPTION 'ContentEvent is append-only: % is not allowed', TG_OP;
END
$fn$;
CREATE TRIGGER "ContentEvent_append_only" BEFORE UPDATE OR DELETE ON "ContentEvent"
  FOR EACH ROW EXECUTE FUNCTION "ehp_content_event_append_only"();

-- 8. Import sync, called by `db:load-content` after each content file. The content SQL files keep
-- writing the staging columns on "StudyItem"; this turns a NEW or CHANGED staging text into a DRAFT
-- revision (origin IMPORT) and never touches text that is already published. A change is compared
-- with the latest IMPORT revision, so reloading an unchanged file creates nothing. If someone already
-- has a working copy open, the import does not overwrite it (a warning is raised instead); only an
-- unsubmitted IMPORT draft is refreshed in place. Returns the number of revisions created.
CREATE FUNCTION "ehp_sync_import_revisions"() RETURNS integer LANGUAGE plpgsql AS $fn$
DECLARE
  item      RECORD;
  lang      TEXT;
  new_text  TEXT;
  new_note  TEXT;
  imported  "ContentRevision"%ROWTYPE;
  open_copy "ContentRevision"%ROWTYPE;
  new_id    TEXT;
  created   INTEGER := 0;
BEGIN
  FOR item IN SELECT * FROM "StudyItem" ORDER BY "id" LOOP
    FOREACH lang IN ARRAY ARRAY['en', 'bn'] LOOP
      new_text := CASE lang WHEN 'en' THEN item."textEn" ELSE item."textBn" END;
      new_note := CASE lang WHEN 'en' THEN item."noteEn" ELSE item."noteBn" END;
      CONTINUE WHEN new_text IS NULL AND new_note IS NULL;

      SELECT * INTO imported FROM "ContentRevision"
        WHERE "itemId" = item."id" AND "language" = lang AND "origin" = 'IMPORT'
        ORDER BY "versionNumber" DESC LIMIT 1;
      IF FOUND AND imported."text" IS NOT DISTINCT FROM new_text AND imported."note" IS NOT DISTINCT FROM new_note THEN
        CONTINUE;
      END IF;

      SELECT * INTO open_copy FROM "ContentRevision"
        WHERE "itemId" = item."id" AND "language" = lang
          AND "status" IN ('DRAFT', 'SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REJECTED')
        LIMIT 1;
      IF FOUND THEN
        IF open_copy."status" = 'DRAFT' AND open_copy."origin" = 'IMPORT' THEN
          UPDATE "ContentRevision" SET "text" = new_text, "note" = new_note, "updatedAt" = now()
            WHERE "id" = open_copy."id";
          INSERT INTO "ContentEvent" ("id", "entityType", "entityId", "action", "fromStatus", "toStatus", "comment")
            VALUES (gen_random_uuid()::text, 'REVISION', open_copy."id", 'IMPORT_UPDATED', 'DRAFT', 'DRAFT', 'Imported draft refreshed from the content file');
        ELSE
          RAISE WARNING 'Study item % (%): a % working copy is open, so the imported change was NOT applied.',
            item."id", lang, open_copy."status";
        END IF;
        CONTINUE;
      END IF;

      new_id := gen_random_uuid()::text;
      INSERT INTO "ContentRevision"
        ("id", "itemId", "language", "versionNumber", "text", "note", "status", "origin", "basedOnRevisionId", "updatedAt")
      VALUES (
        new_id, item."id", lang,
        (SELECT COALESCE(MAX("versionNumber"), 0) + 1 FROM "ContentRevision" WHERE "itemId" = item."id" AND "language" = lang),
        new_text, new_note, 'DRAFT', 'IMPORT', imported."id", now()
      );
      INSERT INTO "ContentEvent" ("id", "entityType", "entityId", "action", "toStatus", "comment")
        VALUES (gen_random_uuid()::text, 'REVISION', new_id, 'IMPORTED', 'DRAFT', 'Created from the content file as a draft');
      created := created + 1;
    END LOOP;
  END LOOP;
  RETURN created;
END
$fn$;
