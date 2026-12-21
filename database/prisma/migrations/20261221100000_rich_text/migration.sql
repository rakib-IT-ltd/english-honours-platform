-- Rich text: a formatted (cleaned HTML) version of a revision's text. The plain `text` column keeps the
-- same content as plain text, so nothing that reads only `text` changes. Existing rows have no html.

-- AlterTable
ALTER TABLE "ContentRevision" ADD COLUMN "html" TEXT;

-- Formatted content stays a reasonable size.
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_html_length_check" CHECK ("html" IS NULL OR char_length("html") <= 400000);
