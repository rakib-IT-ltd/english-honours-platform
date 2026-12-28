# ADR 0011 - Writer Profiles

Status: **approved by the Owner on 2026-12-27; slice 1 (database and API) implemented.**

## Context

Master English needs a shared, English-only reference library about writers: a 15-section profile
for each writer, a Historical Gallery with source and licence records, works grouped by genre (each
with its own page), a timeline, and exam preparation. It is open to every visitor (no sign-in). Only
the Owner may create, edit, delete or publish. Nothing in the existing study library, sign-in or
roles changes.

## Decisions

1. **New tables, nothing reused for the data.** `Writer`, `WriterSection`, `WriterImage`,
   `WriterWork`, `WriterWorkSection`, `WriterTimelineEvent`, `WriterReference`, `WriterExamQuestion`
   (migration `20261227100000_writer_profiles`). Existing tables are untouched. The only additions
   to them are a back-reference on `Book` and `StudyImage` and the new entity type `WRITER` in the
   audit log's CHECK constraint.
2. **Periods and categories are lists on the writer**, not join tables: one writer can be in several
   (Hardy: Victorian and Modern), without duplicate rows. Values are database enums.
3. **The 15 sections** are fixed keys (a CHECK constraint and `WRITER_SECTION_KEYS`), one row per
   writer and key, stored as cleaned HTML plus plain text, exactly like study text. A work page has 9
   sections. Empty sections are simply not shown.
4. **Owner-only, enforced on the server.** The admin routes use `@Roles('OWNER')` (the role is read
   from the database on every request) and every service method checks `assertOwner` again. A
   permission-matrix test lists every route and calls it as anonymous, student, editor, disabled
   Owner and Owner. Editors are refused. No request can set a status, a date or an author.
5. **Simple publication.** A writer and each work are `DRAFT` or `PUBLISHED`; only the Owner moves
   them. (The Draft -> Review -> Approval chain of the study library exists for editors; there are
   none here.) Publishing a writer needs a period, a category and a written Introduction. Visitors
   only ever read published writers and published works; unpublishing a writer hides its works.
6. **Pictures and licences.** Image bytes live in the existing `StudyImage` store (uploaded with
   `POST /admin/images`, shown at `/study-images/<id>`). `WriterImage` adds the record: role,
   section, caption, explanation, historical connection, alt text, source, creator, licence and a
   `licenceVerified` flag. **A visitor sees a picture only when caption, alt text, source and licence
   are filled in and the Owner has marked the licence verified.** The database refuses
   `licenceVerified = true` on an incomplete record. Pictures are never fetched automatically: the
   Owner uploads each one after checking its source.
7. **Honest dates and questions.** Timeline events and works carry a certainty (established,
   approximate, traditional, disputed). A practice question is shown as a "previous examination
   question" only when it is marked source-verified and has a source note.
8. **Library links.** A work may point to an existing page of the academic library (`bookId`); the
   link is shown only while that book and its course are published. Content is linked, never copied.
9. **Static website pattern kept.** Pages will use query strings (`/writers/profile?w=<slug>`), like
   the study pages, because the website is a static export.

## Public API (no sign-in)

- `GET /writers` - published writers; filters `q`, `period`, `category`, `nationality`, `letter`,
  `featured`, `recent`; also the values the filters can offer.
- `GET /writers/:slug` - one complete profile.
- `GET /writers/:slug/works/:workSlug` - one work.

## Owner API

`/admin/writers...` - create, edit, delete, publish and unpublish writers; save the 15 sections;
attach and describe pictures; add works and their sections; timeline events, references and
practice questions. Every change is written to the append-only audit log.

## Slices

1. Database and API (this ADR). 2. Owner editor. 3. Public pages and the homepage section.
2. William Shakespeare as the first complete profile, loaded as a draft for the Owner to review.
3. Later: search, reader suggestions on writer pages, the Android app.
