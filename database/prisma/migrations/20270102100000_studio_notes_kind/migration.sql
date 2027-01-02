-- Content Studio: one new kind of study material, NOTES, for the free-form sections the Owner
-- writes in the Studio (each section has its own name; its text lives in a NOTES unit, in English
-- and in Bangla). Adding a value changes no existing row and no existing kind.
ALTER TYPE "StudyResourceKind" ADD VALUE IF NOT EXISTS 'NOTES';
