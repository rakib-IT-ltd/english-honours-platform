-- CMS Phase 3: a unit created in the admin starts as an unpublished draft, so its StudyItem row
-- has no legacy text yet. The text now lives in ContentRevision, which has its own rule
-- (text or note present, ContentRevision_content_present). The old rule on the legacy columns
-- is therefore removed; nothing reads those columns for students any more.
ALTER TABLE "StudyItem" DROP CONSTRAINT "StudyItem_has_text";
