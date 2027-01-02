# Database Design

Diagram: [`database/documentation/ERD.md`](../database/documentation/ERD.md). Conventions:
[`DATABASE_RULES.md`](../database/documentation/DATABASE_RULES.md). Decision records:
[`adr/0002`](./adr/0002-academic-structure.md) (partly superseded) and
[`adr/0003`](./adr/0003-multi-university-shared-levels.md).

## Implemented (Module 1 - Academic structure, multi-university)

`University`, `Department`, `AcademicProgram`, `AcademicLevel` (shared), `ProgramLevel`,
`AcademicSession`, `Syllabus` (a syllabus version), `SyllabusSource`, `SyllabusVerification`.
Migrations: `20261120213500_academic_structure`, `20261122100000_multi_university_levels`.

- `AcademicLevel` is global: five rows (`HONOURS_1`..`HONOURS_4`, `MASTERS_FINAL`) created by the
  migration as reference data.
- `AcademicProgram` belongs to a university and its department; `ProgramLevel` says which shared
  levels the program offers.
- `Syllabus` = university + program + level + session + version label. Composite foreign keys make
  the database reject a program or session from another university, or a level the program does not
  offer.
- `SyllabusSource.sourceType` distinguishes `OFFICIAL_UNIVERSITY_DOCUMENT` from `OTHER`; only the
  former counts toward verification.

## Users and student profile

- `User`: one row per Firebase account (`firebaseUid`, `email` unique, optional `displayName`,
  `role` = `STUDENT`, `preferredLanguage` `en`/`bn` enforced by a CHECK). No password is stored.
- `StudentProfile` (one per user): university, program, level and optional session. Composite
  foreign keys make the database reject a program or session from another university and a level the
  program does not offer. The session is optional until real sessions exist.

## Courses and books

- `Course` belongs to one `Syllabus` (so it belongs to one university, program, level and session
  version; never copied between them). Unique `(syllabusId, code)`. Credits and marks are optional.
- `Book` belongs to one `Course`; author, publisher, edition and year are optional.
- Both have `publicationStatus` (`DRAFT`, `IN_REVIEW`, `APPROVED`, `PUBLISHED`, default `DRAFT`);
  the public API serves only `PUBLISHED`. Deleting a syllabus or course cascades to its children.

## Study content (ADR 0006)

- `BookSection` (per book; `sequence`, `titleEn/Bn`, `subtitleEn/Bn`, `publicationStatus`,
  `isSample`) and `StudyItem` (per section; `kind`, `sequence`, `textEn`, `textBn`, `noteEn`,
  `noteBn`; at least one text required by a CHECK).
- Field use by kind: ORIGINAL_TEXT `textEn` (paragraphs); BANGLA_EXPLANATION `textBn`; SUMMARY,
  CRITICAL_ANALYSIS, CENTRAL_IDEA, NOTES `textEn` and/or `textBn`; QUOTATION `textEn` = the quotation,
  `noteEn/noteBn` = its meaning; QUESTION_ANSWER `textEn/textBn` = question, `noteEn/noteBn` =
  answer; VOCABULARY `textEn` = word, `textBn` = Bangla meaning, `noteEn` = English meaning.
- **Revisions (ADR 0008, Phase 1):** the text students read is the PUBLISHED `ContentRevision` of each
  language of a unit; the text columns above are the import staging area written by the content files.
  `ContentEvent` is the append-only audit trail; `StaffGrant`/`StaffScope` record editor assignments.
  Rules in the migration SQL: one PUBLISHED and one open working copy per unit and language, language
  codes, version numbers, text-or-note, append-only events.
- Student data: `Bookmark`, `StudyNote` (one per user and section, 1-5000 characters),
  `SectionProgress` (`openedAt`, `completedAt`). Deleting a user or section cascades.
- `Book.genre` (short label, e.g. "Essay / Prose").

## Not yet designed

Topics, authors, literary works, learning resources,
content workflow (Draft -> Academic Review -> Approval -> Publication), question bank, progress. Each is designed when its module is approved. Courses will
attach to `Syllabus`, so they inherit the university.
