# Changelog

## Unreleased

### Easier editing: fixed toolbar, resizable writing boxes, collapsible sections

- Every formatting editor now has its own height (comfortable default, limits from 240px to most of the screen). The formatting toolbar stays fixed at the top of its box while only the text scrolls, so formatting is always in reach, independently in each editor.
- A grip at the bottom-right corner of every writing box resizes it by mouse, by finger, or with the up/down arrow keys. Resizing one box never changes another.
- In the Content Studio each section is a collapsible panel: all start closed, any number can be open at once, and a newly added section opens by itself. Closed sections keep their editors (text, formatting, saved or unsaved) and their heading shows "Saving…" or "Not saved" when needed.
- On phones the toolbar is one row that scrolls sideways, with larger touch targets, and the page never scrolls sideways.
- No change to the editor library, the saved text, published material or student pages.

### Admin trimmed to the Content Studio; book renaming; script to delete the old content

- The Owner's Admin page now shows only **Content Studio** and **Writer profiles**. The old screens (review queue, team, books and sections, reader suggestions) are no longer linked; their data and the server side are untouched. Editors keep their page.
- Content Studio: **Rename this book** (English and Bangla names) under the book's heading; the book list shows the new name at once.
- New command `pnpm db:delete-old-content` removes the old study material (every reading section not written in the Content Studio, plus the questions in the question banks). Books, subjects, users and Studio sections stay. It is a dry run unless `--apply --backup <file>` is given; it then checks the backup matches the database (made by `pnpm db:export-content` within 2 hours) and asks for the typed phrase `DELETE OLD CONTENT`. Deleting a section also deletes students' notes, bookmarks and progress on it. Undo: `pnpm db:restore-content` with the backup file.
- Running `pnpm db:load-content` again would put the old content files back, so do not run it after deleting.

### Content Studio, part 3: students and the Android app can read Studio sections

- The student reader on the website shows a Studio section as one formatted text with its English | বাং switch, a "Reading" tab and the student's own notes. Bookmark, "mark complete", previous/next and progress work as for every other section. The Owner sees an "Edit in Content Studio" link.
- Search finds Studio text and opens the section itself (not the student's notes tab).
- Android: the app knows the new kind and draws the formatted text with the same switch. Old app versions simply do not show Studio sections.
- The Bangla word "পাঠ" (Reading) is marked `// to review`.
- Nothing published before changes. Old material stays until the Owner asks for it to be removed.

### Content Studio, part 2: the one-page Studio (Owner only)

- New page **Admin → Content Studio**. The Owner chooses Level → University → Year → Subject → Book (each step opens after the one before; a single choice is taken automatically), then writes the book's sections on one page.
- Sections have any name the Owner gives, can be added, renamed, deleted (with a warning that it also removes what students saved on it) and reordered by drag-and-drop or Move up/down. Each section has an English and a Bangla editor, using the same formatting editor as the rest of the admin.
- Text saves by itself shortly after typing, with a visible "Saving… / All changes saved" status. If the connection drops the text stays in the box and is retried; other refusals are shown and nothing is lost silently. Publish stays disabled while anything is unsaved.
- Preview shows the whole book in the saved order (English or Bangla). Publish and "Hide from students" each ask for confirmation; publishing goes through the existing publication system.
- Backend: `GET /admin/studio/catalog` (the choices) and reorder now returns each section's fresh save time. Owner only, enforced on the server.
- Students still see nothing new until part 3 (their pages and the Android app learn to show these sections). Existing books and their published material are untouched.

### Content Studio, slice 1 of 3: backend and database

- New kind of study material, `NOTES` (migration `20270102100000_studio_notes_kind`, adds one value, changes no row). A Studio section is a normal section of a book with one `NOTES` unit holding the text in English and in Bangla, so it uses the existing revision workflow, audit trail, publishing and student endpoints.
- New Owner-only routes under `/admin/studio`: read a book's Studio sections with both languages (draft and published), add, rename, reorder (all at once), delete (needs `confirm`), save one language as a draft (for auto-save), publish and unpublish. Each is checked by the route guard and again inside the service.
- Publishing goes through the normal submit and approve-and-publish steps for every changed language, skips empty sections, refuses when the book or course is not published, and can be run again after a failure. Editing a published section creates a new version of the same unit: no duplicate resources.
- Existing sections, units and published material are not touched, and the Studio lists only its own sections. 9 new tests (with a real database) cover custom sections, Bangla, formatting, drafts staying private, publishing, updating, unpublishing and owner-only access.
- Not visible yet: the Studio page (slice 2) and the student and Android display of Studio sections (slice 3).

### Android home: no "Signed in as" card

- The Android home page no longer shows the "Signed in as … Complete your profile" card, so it matches the website. The menu still shows the account (My profile, Sign out).

### Study material: The Old Man and the Sea (draft)

- New content file `nu-english-masters-2013-2014.study-old-man-and-the-sea.sql` (Masters Final, paper 311109 Modern Novel) with the material you supplied: 3 summaries, the Bangla explanation, critical analysis (8 themes, major symbols, critical evaluation), 2 quotations with Bangla meaning, 25 vocabulary words and the Questions & Answers (3 broad questions with answers, 10 short questions without answers).
- Everything loads as **Draft**; nothing is visible to students until it is reviewed and published. The original file and its SHA-256 are kept in `academic-content/literature/the-old-man-and-the-sea/`.
- Left out on purpose: a stray web-page heading in the file ("1.5 billion-year-old Earth ... Live Science") and the "Exam tip" line. The novella's own text was not supplied, so the book has no Original Text resource.

### Syllabus page: path next to the back button

- "Back to home" and the path (National University › Masters Final) now sit on one line; the word "University:" before the name is gone.
- The blue chip above the level title shows just the university name (no "Selected University:").

### Patch script: no more false "Done"

- `scripts/apply-patch.ps1` now checks the commit and the push. If GitHub refuses the push it fetches what is new and tries once more, and if the update still did not reach GitHub it says "NOT DONE" in red instead of "Done".

### Footer: smaller, no link buttons; phone menu closes after a tap

- The footer no longer has the About Us / Contact / Writers / Privacy Policy / Terms of Use buttons on any screen size, and it is smaller (smaller logo and text, less spacing): name and tagline, one verification line, the copyright.
- Fix: on a phone, tapping About, Help or Contact left the menu open over the page, because those links stay on the home page. The menu now closes after any link is tapped.

### Syllabus page: fewer lines

- Removed the three note lines under the figures of "Syllabus Overview" (department, session, and the "checked against an official university document" line). The Verified / Not yet verified badge at the top of the card stays, so a syllabus is never shown as verified when it is not.
- Only one way home: the breadcrumb no longer starts with "Home", and on every page that has a "Back to home" button the header no longer shows its own "Home" link (it also stayed highlighted on pages that were not the home page). The logo still leads home everywhere, and the home page itself keeps its "Home" link.

### Word of the day: a simple card with an example sentence

- The card now shows only the word, its Bangla meaning, the English explanation and one example sentence (no book link).
- New: an optional **Example sentence** for an English vocabulary entry. It has its own box in the editors (the Owner's in-page editor and the Admin unit editor), goes through the same Draft → Review → Publication steps and is kept in the version history. It also shows under the word in the book's vocabulary list. Existing words simply show no example until one is added.
- Database: one new column (`ContentRevision.example`, migration `20261230100000_vocabulary_example`). It is added automatically when the API starts; nothing existing is changed or removed.
- The Android home page shows the same simple card, and "Word of the day" now sits under Writer Profiles there too.

### Home page: fewer cards, smaller sections

- Removed the "Signed in as ... Change my university and level" card (the profile is one tap away in the header).
- "Word of the day" now sits under Writer Profiles.
- "What happens next?" and "Why choose our platform?" are smaller (tighter spacing and text).

### Phone menu: a tidy panel

- The three-line menu on phones is now laid out as a panel: Home, About, Help and Contact are equal-height rows with dividers and an arrow (the open page is marked in gold), "Suggest an improvement" is one full-width yellow button, language and Search sit side by side, Admin and Sign out share a row, and the profile (photo or icon with its name) has its own row. Wide screens are unchanged.

### Android home page: small-screen fix

- A level card could overflow on a very narrow screen (the "Coming soon" label next to the arrow); the label now shrinks with an ellipsis. The "failed load" test now opens Honours first, because the university list loads only after a level is chosen.

### Test fix: profile page test no longer races the account load

- The "saves a phone number and study details" test typed into the form before the account had arrived, so the form's own fill-in could erase the typed phone number and CI failed now and then. The test now waits for the account first. No change to the app.

### Android home page: the new design

- The Android home page now follows the website's final design: "Learn English. / Move Forward." hero with the books picture, four level cards (SSC and HSC show "Coming soon"; Honours and Masters open the university step below the cards), a Writer Profiles section under the cards (a plain note until a writer is published, "View All Writers" opens the library), and the Study Materials / Video Lectures / Exam Preparation / Useful Links strip.
- Honours and Masters only offer programs of that kind (the app asks the API with `programmeType`); when exactly one program matches it is chosen automatically and the program step is skipped, as on the website.
- A saved course (this phone's, or the student's profile) still starts preselected, below the feature strip.
- Header and footer use the deep navy with a gold "English" in the name; the phone menu is one right-aligned column; the footer is small (name, tagline, verification note, copyright) without link buttons.
- The shared website wording was regenerated (`tool/generate_web_text.mjs`); the profile page keeps its current wording. Flutter could not be compiled where this was written, so the Flutter CI run is the check.

### Changed (header, footer, icons)

- Phone: the footer no longer lists About/Contact/Writers/Privacy/Terms and is much smaller; the opened menu is one tidy column on the right (links, "Suggest an improvement", then the language, search, Admin, Sign out and profile buttons in one right-aligned row).
- Wide screens: the header stays on one row (the buttons no longer drop to a second line).
- The header's profile icon shows the student's uploaded photo (the person icon when there is none).
- Browser-tab and home-screen icons now use the new circular logo (`icon.png`, `apple-icon.png`, `favicon.ico`). Browsers cache tab icons, so it may take a refresh or a reopen to appear.

### Changed (home page: Writer Profiles placeholder)

- The Writer Profiles section now always shows under the level cards. Until a writer is published it holds a plain note ("will appear here soon"): no names, pictures or links are invented.

### Changed (home page order)

- The Writer Profiles section now sits directly under the academic level cards, as in the design. A student's saved course moved below the feature strip; the Honours/Masters choice still opens right under the cards.

### Changed (logo)

- New logo: the yellow circle only, cropped tightly with transparent corners (no white border), on the website, in the Android app and as the Android launcher icon.

### Changed (new homepage design)

- The home page, header and footer follow the final design: "Learn English. Move Forward." hero, four level cards (SSC, HSC, Honours, Masters), Writer Profiles strip, feature strip and a new footer.
- Honours and Masters open the same flow as before: university, then level (the programme step is skipped when a university has only one programme of that kind), then the syllabus. The programmes are filtered by their type (`programmeType`). Signed-in students with a saved course still get their course preselected below the cards.
- SSC and HSC are shown as "Coming soon" (not clickable) until they are built. Video Lectures, Exam Preparation and Useful Links are shown but not linked yet. Privacy Policy and Terms of Use are plain text until the pages exist. No social icons yet (no accounts given).
- The "What happens next?" and "Why choose our platform?" sections stay below the feature strip because the About and Help links point to them. The language button, Admin and Sign out stay in the header; Search is now an icon.
- No backend or data change.

### Added (Writer Profiles: Android, slice 5c)

- The Android app has a "Writers" page (menu): a library with search by name and filters by literary period and kind of writer, a profile page (sections, works, timeline, pictures with their credits, practice questions, references) and a page for each work, with a link to the study text when the work is in the library.
- Search shows "Writers" and "Works of writers" and opens them. Writer pages need a connection and show only what the website shows (published, checked material).
- Not compiled in the sandbox: the CI Flutter job is the check.

### Added (Writer Profiles: reader suggestions, slice 5b)

- Readers can send a "Suggest a correction" note from any published writer or work page (optionally naming the part). It is stored as pending, never changes what readers see, and has the same protections as book suggestions (hidden trap field, at most two links, five per ten minutes per address).
- New table `WriterSuggestion` (migration `20261228100000_writer_suggestions`; the writer's suggestions go with the writer, a deleted work only unlinks).
- Owner-only inbox at Admin > Writer profiles > Reader suggestions about writers: status tabs with counts, a private note, and Pending / Accepted / Rejected / Implemented. Each decision is written to the audit trail. Accepting does not edit a profile.

### Added (Writer Profiles: search, slice 5a)

- Search now also finds **published writers** (by name) and **published works** (by title), shown in
  "Writers" and "Works of writers" groups that link to the profile pages. Drafts, unpublished
  writers, and works of unpublished writers never appear (tested against a real database).
- The search reply gains `writers` and `works` lists; the web page also works with a server that
  does not send them. No database change.
- Still to come (slice 5b/5c): reader suggestions on writer pages, and the Android app.

### Added (Writer Profiles: Shakespeare draft, slice 4 of 5)

- `docs/writers/shakespeare.draft.json`: a complete **DRAFT** profile of William Shakespeare for the
  Owner's academic review: all 15 sections, 15 works (each with a short Introduction), a timeline
  with date-certainty labels, references and practice questions. Written in original words; facts
  were checked against the Folger, RSC and Shakespeare's Globe pages listed in its references.
  Uncertain dates (birthday, "lost years", play dates) are marked on purpose. The questions are
  practice questions, none is called a past examination question.
- New command `pnpm db:import-writer -- <file.json> --owner you@example.com` (script
  `backend/api/scripts/import-writer.mjs`). It creates **drafts only**, as the given Owner, writes
  the audit trail, never overwrites (a second run changes nothing), and never publishes. Nothing is
  imported unless it is run on purpose. It does not import pictures.
- `docs/writers/shakespeare-image-checklist.md`: the Commons pages to use for the pictures, with
  the licence leads to verify. The Owner uploads each picture and ticks the licence as checked.
- No database migration and no change to the running site.

### Added (Writer Profiles: public pages, slice 3 of 5)

- New public pages (English only, no sign-in): **Writers** (`/writers`: search by name, filter by
  period, category and nationality, A–Z, featured, recently added), a **writer profile**
  (`/writers/profile?slug=...`: header with the verified portrait, a contents list, the sections that
  have text, works grouped by kind, timeline with date-certainty labels, historical gallery with a
  lightbox, practice questions, references) and a **work page** (`/writers/work?writer=...&work=...`).
- A "Writer profiles" section on the home page (featured writers, "View all writers") and a
  "Writers" link in the menu. The section does not appear until a writer has been published.
- Honest by design: only pictures whose caption, source and licence are recorded and checked are
  shown, each with its credit; a writer without one shows initials. A question is called a
  "Previous examination question" only when its source is recorded as verified, otherwise "Practice
  question". Works link to the library only while that book is published.
- No backend or database change.

### Added (Writer Profiles: Owner editor, slice 2 of 5)

- New Owner-only screens in the web admin: **Writer profiles** (list and "Add a writer"), a writer
  editor and a work editor. The editor has tabs for Details, the 15 Sections (rich text), Pictures
  (upload with source, creator and licence record and an "I checked this licence" tick), Works,
  Timeline (with date certainty), References and Practice questions, plus Publish/Unpublish that
  says what is still missing. Everything starts as a draft; readers see nothing yet (the public
  pages are the next slice).
- A "Writer profiles" link in the Owner panel of the admin home. Editors do not see it and the
  screens show "Only the Owner" to them; the server refuses them regardless.
- New API route `GET /admin/writers/works/:workId` (Owner only) so the work editor can open a work
  with its draft sections. Added to the permission test matrix.
- No database change.

### Fixed (Writer Profiles: schema matches the migration)

- The database check "Migrations match schema.prisma" failed because the two list columns of a
  writer (`periods`, `categories`) had an empty-list default in the migration but not in
  `schema.prisma`. The schema now declares the same default. No migration change, nothing changes
  in the database or the behaviour.

### Added (Writer Profiles: database and API, slice 1 of 5)

- The groundwork for **Writer Profiles**, an English-only reference library about writers that
  everybody can read without signing in (see `docs/adr/0011-writer-profiles.md`). This slice has no
  visible pages yet.
- New tables for writers, their 15 profile sections, pictures with a source and licence record,
  works by genre (with their own sections), timeline events, references and practice questions.
  One new migration; nothing existing is changed.
- Public routes `GET /writers`, `GET /writers/:slug` and `GET /writers/:slug/works/:workSlug`
  show only published writers and works. A picture is shown only when its caption, alt text,
  source and licence are filled in and the Owner has marked the licence as verified.
- Owner-only routes under `/admin/writers` to create, edit, delete, publish and unpublish writers
  and to manage everything attached to them. Editors and students are refused on every route
  (tested for each route), no request can set a status or date, and every change is written to the
  audit log.

### Changed (Android: search opens the right tab)

- In the app, a search result for study material now opens the part on the tab where the match was
  found (for example the vocabulary tab for a word), as the website does. Before, it always opened
  the first tab. Results for books and parts, and question-bank results, behave as before.

### Changed (smaller banner in the app)

- The banner at the top of the app's home page is about a third shorter (less space around it, a
  slightly smaller heading and text), like the website's, so the course choice below it shows
  sooner. No wording changed.

### Changed (new logo)

- The new round logo (black ring with the red roof letter) replaces the old one: website header and
  footer, browser tab icon, phone home-screen icon of the website, the app's launcher icon and the
  logo shown inside the app. It is cropped to a circle on white, as before. Colours of the pages
  were not changed.

### Changed (Admin button for the Owner only)

- The **Admin** button in the website header is now shown only to the Owner. Editors no longer see
  it. Nothing else changed: an Editor who opens the admin address directly still gets the content
  tools, and every action is still checked on the server (only an Owner can approve and publish).

### Changed (smaller home-page banner)

- The banner at the top of the website's home page is about a third shorter (less padding, a smaller
  heading and picture) so the course choice below it is visible sooner. No wording changed.

### Added (Android: profile photo)

- The profile page in the app shows the student's round picture (their first letter until there is
  one) with **Add / Change photo** and **Remove photo**. The picture is chosen from the phone's
  gallery with the system chooser (new library `image_picker`; no permission is asked), made small on
  the phone (512 pixels, JPEG) and sent to the same private `PUT /me/photo` the website uses.
- The file type is checked from the file's own first bytes, and a picture over 400 KB is refused
  before it is sent. Taking a new photo with the camera is not offered.

### Added (share a question)

- Every question in the website's question lists has a **Share** button. On a phone it opens the
  phone's own share sheet (WhatsApp, Messenger, SMS...); on a computer it copies the message. The
  message is the question, its answer (cut at 600 letters when long), the name "Master English", and
  the link of the page.
- The Android app has the same **Share** button under each question's answer. It opens the phone's
  share sheet through a few lines in `MainActivity` (no new library); the link points to the book's
  question list on the website (`WEB_BASE_URL`, default the live site).

### Added (word of the day)

- The home page of the website and of the app shows a **Word of the day**: one published vocabulary
  entry (the word, its Bangla meaning, its note and the book it comes from), the same for everybody
  all day. It changes at midnight in Bangladesh and goes through all published entries in turn. The
  word is taken only from vocabulary that is already published; nothing is written for it, and the
  card does not appear until some vocabulary has been published.
- New public endpoint `GET /study/word-of-the-day`. The website card also links to the book's
  vocabulary list.

### Added (search)

- New **Search** page (link in the website menu, `/search?q=…`): finds published **books** (title or
  author), **parts of books** (titles) and **study material** (the text or note of any unit, including
  the question and the answer), in English or Bangla, upper or lower case. Each result links to its
  place: the book, the section on the matching tab, or the book's question list.
- New public endpoint `GET /search?q=` (2 to 80 characters; at most 5 books, 10 parts and 30 units; one
  hit per unit). It reads only what students can already read: a draft, archived or hidden section,
  book or unit never appears. `%`, `_` and `\` typed by a student only ever match themselves.
- Android has a **Search** screen too (menu → Search) with the same results; each result opens the book,
  the section or the book's question list. Search needs a connection and is not saved on the phone.

### Added (continue where I left off)

- The **home page** (website and Android app) shows a card to a signed-in student who has opened a
  section: the book and part to continue with, how many parts of the book are finished, and a button
  that goes straight there. When the last part opened was finished, the next unfinished part of the
  same book is offered; when the whole book is finished the card says so and offers to read again.
- New endpoint `GET /me/study/continue` (signed-in only). The question bank and hidden sections are
  never offered. Nothing is shown before something was opened or when signed out.

### Changed (colours taken from the logo)

- The website and the Android app now use the logo's blue (primary, deeper shade for headings and
  hover) and orange (accents, the Suggest button, bookmarks, notices) instead of navy and gold. Tints
  for notices became soft orange. Text colours were chosen for readable contrast (blue on white 7:1).
  Only colour values changed; layouts are the same.

### Changed (the app is now called "Master English")

- New name in the website header, footer, study header, page title and home heading, and in the
  Android app (launcher name, header, home heading), in English and Bangla screens alike. The
  descriptive text that says the content is for English Honours students is unchanged.

### Changed (the platform logo)

- The supplied logo, cropped to a circle with a white background, replaces the placeholder open-book
  mark: website header, footer and tab icon (`logo.png`, `icon.png`, `apple-icon.png`), the Android
  app's header and footer, and the Android launcher icon. Nothing of the picture is cut off.

### Changed (Android: questions grouped by type)

- The app now shows questions under **Brief / Short / Broad** headings, like the website, with
  questions not sorted yet last. A book with no sorted question keeps the plain list.

### Added (a proper student profile)

- **My profile page** now has a header card with the student's round **photo** (or initials), name and
  e-mail, a **Personal details** card (full name, phone number) and a **Study details** card
  (university, program and level as before, plus college or institution, session, class roll number
  and registration number). Everything is optional and only the student sees it.
- **Photo:** the website crops it to a square, shrinks it (400 px, at most 350 KB) and stores it in the
  database (new table `ProfilePhoto`, migration `20261225300000_profile_details`). It is never public:
  it is read only by its owner through `GET /me/photo` (with the sign-in token). `PUT /me/photo` and
  `DELETE /me/photo` save and remove it; only JPEG, PNG and WebP are accepted, checked by their bytes.
- **Details:** new `User` columns `phone`, `rollNumber`, `registrationNumber`, `sessionLabel`
  (the session as the student writes it; the official session table is unchanged) and `collegeName`,
  saved with `PATCH /me`. A phone number must be 7 to 15 digits (a leading + is allowed).
- No address is collected. Android now shows and edits the text details (see below); the photo is
  website-only for now.

### Fixed (Android build)

- The profile screen was missing an import, so the Android tests did not compile; fixed.

### Added (Android: profile details)

- The profile page in the app shows a **My details** card (phone, college, session, roll, registration)
  with an **Edit details** dialog, saved with `PATCH /me`. Empty fields clear that detail. The profile
  photo is not in the app yet because it needs a new picker dependency.

### Changed (a clear back button on every inner page)

- **One back button style everywhere on the website**: a rounded outline button with an arrow
  (`BackLink`), at the top of every inner page: sign in / register, profile, syllabus, book details,
  suggest an improvement, the study centre, resource pages, the reader, and the admin screens. Pages
  built on the shared page shell take a `back` option for it.
- **The reader's back button remembers where you came from**: opened from a resource page
  (for example Vocabulary), it goes back to that resource; otherwise to the study centre.
- Android already has the system back arrow in every screen bar, so it is unchanged.

### Changed (Questions & Answers belong to the whole book)

- **One list of questions per book**, not part by part. Every book now has one special "question
  bank" section (new column `BookSection.isQuestionBank`, migration
  `20261225200000_question_bank_section`) that holds all the book's questions. The migration moved the
  existing questions into it, keeping their order, and gave every book one (new books get theirs when
  they are created). Student and Owner pages show the questions as a single list in brief / short /
  broad groups, with no "Introduction" card and no "New part" wording ("Question 1", "New question").
- The question bank is hidden from reading lists, progress and next/previous navigation, and from
  the sync list until it has a published question. It always stays last; new reading sections are
  numbered before it and it cannot be moved.
- Android keeps working unchanged: it sees the bank as one more section called "Questions & Answers".
- Note: re-running `db:load-content` would put questions back into reading sections; do not re-load
  question content from the old SQL files.

### Added (pictures in study text, Slice 4)

- **The Owner can put pictures into study text.** The formatting editor has an "Insert picture"
  button: choose a JPEG, PNG or WebP file, type a short description (required, for readers who cannot
  see the picture) and add it. The website shrinks the picture first (longest side 1600 px); the
  server accepts at most 1.5 MB and checks the file's real type from its bytes (no SVG, no GIF).
- **Where pictures live.** In the existing database (new table `StudyImage`, migration
  `20261225100000_study_images`), not a new service: no card or Firebase Storage needed. A picture is
  served publicly at `/study-images/<random id>`; the API and its tests are in `study-images/`.
  Only the Owner can upload (`POST admin/images`).
- **Safe by construction.** The text cleaner keeps an `<img>` only when it points at one of our stored
  pictures (the address is rewritten to `/study-images/<id>`); pictures from anywhere else, `data:`
  pictures and every other picture attribute are removed. A unit still needs some words: a picture
  with no text cannot be submitted.
- **Android** draws the pictures inside formatted text (only ever from our own API).

### Added (Questions & Answers in three groups)

- **Brief, short and broad questions.** A question now has a type (new column `StudyItem.questionType`,
  migration `20261224100000_question_types`; existing questions stay "not sorted" until the Owner
  sorts them). Students see the Questions & Answers resource in three groups: Brief questions, Short
  questions and Broad questions (questions not sorted yet follow under "Other questions"; a section
  with no sorted questions looks exactly as before). The public API adds `questionType` to every unit.
- **For the Owner**, in the in-place editor: the questions are listed in the same three groups, there
  are "Add a brief / short / broad question" buttons, and each question has a "Question type" picker.
  Sorting an existing question is Owner-only on the server and recorded in the audit trail; it shows to
  students as soon as it is saved. Only a question can have a type (the database enforces it).
- Android still lists questions in one list for now (it ignores the new field).

### Changed (Owner: each resource page shows every section, with a place to write)

- On a resource page (for example Original Text) the Owner now sees a card for every section of the
  book (Section 1, Section 2, ...), drafts included, each with its published text and an **Edit** /
  **Add text** button that opens the editor in place, and a clear **+ Add section** button (a new
  section is a private draft called "Section N"). Works for books that have no material yet.
  Students still see only what is published.

### Changed (Header button, and every book can be filled in from the study pages)

- **"Suggest an improvement" is now a gold button in the site menu, right beside Contact** (English and
  Bangla), so it is easy to see from the home page and every other page.
- **The Owner can now work on any book, not only the ones that already have material.** On the study
  centre and on each resource page the Owner sees all study resources as open tiles and a list of every
  section of the book, drafts included, with an "Add a section" form (new sections are private drafts).
  A section that is not published opens for the Owner only, with every resource tab, the same editor and
  a clear "only you can see it" notice. Inside any resource, "Add a part" creates a new part (saved as a
  private draft, or saved and published). Students see no change: they still see only what is published.

### Added (Formatted study text on Android)

- The Android app now shows the website's formatted text: bold, italic, underline, strikethrough,
  colours, highlight, headings, alignment, indent, spacing, bullet / numbered / nested lists, quotes,
  dividers and tables, in English and Bangla. Plain units look exactly as before, and an older reply
  without formatted text still reads.
- Done with a small built-in reader for the few tags the server allows (no new package). Links are shown
  but not yet opened (needs `url_launcher`, on the list). Quotation text, questions and vocabulary keep
  showing as plain text for now.

### Added (The Owner edits study pages in place)

- **An "Edit" button on the reading page, visible only to the Owner.** It swaps the reading text of the
  open resource tab for the formatting editor (every part, in each language), with **Save changes**,
  **Save and publish** and **Cancel**. Design and layout for students are unchanged.
- **Save changes** keeps the work as a private draft; students keep seeing the published version.
  **Save and publish** saves, submits and approves in one step (all recorded in the audit trail), then
  the page shows the new text. Saving again updates the same draft, so no duplicate versions appear.
- **Protection against losing work:** leaving or reloading with unsaved changes warns first, and
  Cancel asks before discarding. A version waiting in review is not editable here (a link opens it in the
  admin editor).
- **Safety is on the server.** The button is only a convenience: the draft, submit and approve routes
  still check the signed-in role, so a hidden button is never the only protection.

### Added (Formatted text in the editor)

- **A Word-like editor** replaces the plain box for long study text (everything except vocabulary and
  short Bangla quotations): bold, italic, underline, strikethrough, font and size, text colour and
  highlight, paragraph and Heading 1-3, alignment (left, centre, right, justify), line spacing, space
  after a paragraph, indent, bullet / numbered / nested lists, quote, divider, links, tables, undo / redo
  and clear formatting. English and Bangla, on phone and desktop. Opening a draft never marks it changed.
- **Stored safely:** formatted text lives in a new `ContentRevision.html` column (migration
  `20261221100000_rich_text`). The server cleans it on the way in and again on the way out (only known
  tags, a short list of style properties, `http/https/mailto/tel` links; scripts, event handlers, frames,
  forms and unsafe addresses are removed). A request sends either `text` or `html`, never both.
- **Plain text is still kept** next to the formatted version (derived by the server), so version
  comparison, search and the Android app keep working. Old plain units open in the editor as paragraphs
  and are unchanged until someone edits them.
- **Students** see the formatted version on the website. The Android app shows the plain text until its
  formatted display is added in a later step. Images are not part of this step.

### Added (Suggest an improvement + the Owner's suggestion inbox)

- **Public "Suggest an improvement" form** (`/suggest`, linked at the bottom of every study page). Anyone,
  signed in or not, picks university → program → academic year → subject → book, optionally a section and
  a kind of study resource, and writes the suggestion. Steps with a single choice are chosen
  automatically; opened from a study page, the form is already filled in for that book and section.
  English and Bangla.
- **Private inbox for the Owner** (`/admin/suggestions`): newest first, filters by status, academic
  year, subject, book and section, the submission date and time, a private note, and the four statuses
  Pending / Accepted / Rejected / Implemented, changed by hand. Editors and students cannot open it.
- **Suggestions never change study material.** They live in their own table (`Suggestion`, migration
  `20261220200000_suggestions`), start as Pending, and accepting one edits nothing: the Owner opens the
  material, edits and publishes it as usual, then marks the suggestion Implemented. Every decision is
  written to the audit trail.
- **Backend rules:** `POST /suggestions` is open but only for public books and sections, refuses a
  request that tries to set a status or reviewer, limits text size and links, ignores robots that fill a
  hidden field, and allows each address a few suggestions per ten minutes. The inbox routes
  (`/admin/suggestions`) are Owner-only and included in the permission-matrix test.
- Existing design untouched: the new pages reuse the sign-in form and admin styles; only new CSS rules
  were added.

### Changed (Android app: website look, slice 3 of 3 — sign in and profile)

- **Sign in / Create your account** page like the website's: serif title, white "Continue with Google"
  button with the four-colour G and its hint, the "or" divider, labelled fields with the website's
  rounded borders, the navy button, and the "I already have an account" / "Create an account" link. The
  header and footer are the same as every other page. Sign-in logic and messages are unchanged.
- **Profile page** "Your academic identity": the saved name/e-mail/role band (name can be edited), the
  website's three numbered steps (university, program, level) and the navy "Save my profile" button with
  "Your profile has been saved." and "Back to home". Choosing a level here only saves; it does not open
  the syllabus. Staff notice and Sign out stay.

### Changed (Android app: website look, slice 2 of 3 — the study side)

- **Study centre** like the website's: navy study header (logo, language, home, book title, author · year,
  course), the "Study material language" EN | বাংলা switch, a "Continue learning" card with the reading
  progress bar, the eight coloured study resources (greyed "Not available yet" when a book has none), the
  book's structure list (done ✓, bookmark) and a link back to the syllabus. The syllabus "Study centre →"
  button opens it.
- **Resource pages**: one card per section with that kind of material (summaries, quotations, …), chips
  to jump between resources, and "My Study Notes" listing your own notes.
- **Reader**: one chip tab per kind of material in the section, your own note (save / delete), bookmark,
  "Mark section as complete" / reopen, previous / next, and the saved-copy notice when offline.
- **Progress, bookmarks and notes** use the same account API as the website (`/me/study/...`) and only work
  when signed in; signed out the pages show "Sign in to save your progress, bookmarks and notes."
- Bottom tabs Home / Reading / My Notes as on the website. The earlier chapter-list, reader and book
  screens are no longer reachable but their files are kept.
- Not in this slice: profile and sign-in pages (slice 3).

### Changed (Android app: website look, slice 1 of 3)

- The app now looks like the website on its **public pages**: the navy header with the logo and a menu
  button (Home, About, Help, Contact, language, sign-in, profile), the Home page (hero, the three
  numbered steps with round badges and a gold ring on the chosen card, "Your syllabus", "What happens
  next?", "Why choose our platform?"), the navy footer, and the Syllabus page (banner, three tabs,
  overview, book list with course filter, course details).
- All wording is copied from the website in both languages by `apps/mobile/tool/generate_web_text.mjs`
  into `lib/shared/l10n/web_text.dart` (run it again after changing the website wording).
- The bottom bar (Home / Study / Account) is gone, as on the website; the account is reached from the
  menu (**Sign In**, **My profile**, **Sign out**).
- Not in this slice: the study centre, reading and notes pages (slice 2) and the profile and sign-in
  pages (slice 3) still have the earlier look. The website's "Project on GitHub" footer link is left
  out until the app can open links.

### Added / Fixed (Android app, after the first phone test)

- **Book page** (like the website's): opening a book now shows its course, author, publisher, edition,
  year and description, with a **Study centre** button to the chapter list. Before, the app jumped straight
  to the chapters. Details that cannot be loaded are simply left out; the button always works.
- **Sign-up error detail**: when sign-in or sign-up fails for an unexpected reason, the message now also
  shows the technical code in brackets (for example `(operation-not-allowed)`), so the real cause can be
  found instead of only "Something went wrong".

### Fixed (Android APK workflow)

- The cloud build uses Java 21: with Java 17 Android's lint check crashed inside the Firebase plugin
  (`NoSuchMethodError: List.removeLast()`) and no APK was produced.

### Added (Android app, slice 2: navigation, sign-in, profile)

- **Bottom bar** with Home (choose course), Study (syllabus, books, reading) and Account; a **Home button**
  on the inner reading screens takes you back to the tab's first screen.
- **Sign in / create account** with e-mail and password or Google (Firebase Authentication, the same project
  as the website), password reset, sign out. Errors in plain English and Bangla.
- **Account tab**: name (editable), the saved course (stored in the profile through `PUT /me/profile`, and
  adopted on another phone), role label; staff see that Admin lives on the website. Reading never needs an
  account.
- The app asks the API only with a token for `/me`; public study reads stay token-free.
- Two packages added: `firebase_core`, `firebase_auth` (no `google-services.json`, no Gradle plugin: the
  public identifiers are passed with `--dart-define`).
- The build workflow takes the Firebase identifiers from repository **variables** and an optional fixed
  signing key from **secrets**; Gradle signs with it when present (`docs/ANDROID_SIGN_IN.md`).
- **Needs a one-time setup** (Firebase Android app, four GitHub variables, a signing key) before sign-in works
  in the built APK: see `docs/ANDROID_SIGN_IN.md`. Not compiled where it was written.
- Not in the app yet: bookmarks, notes, progress, About/Help/Contact (later slices); Admin stays on the website.

### Changed (Android app: look and feel)

- The app now looks like the website: navy header band with gold accents, serif headings, a card for the
  course choice, book and section rows with coloured badges, a verified/not-yet-checked pill, and each kind of
  study note in its own soft colour with an icon (original text in a serif face, Bangla with roomier lines).
- No change to what the app reads or stores, no new packages.

### Added (Android app: platform folder and test APK)

- Android platform folder generated; application ID `bd.mdrakib.englishhonours`.
- The release build now has the **internet permission** (Flutter only adds it to debug builds, so without it the
  installed app could not reach the API) and the app name is "English Honours".
- GitHub Actions workflow `Android APK`: runs the app tests, builds a test APK against the live API and offers it
  as a download. Debug-signed, no secrets, not for the Play Store.

### Added (Android app, slice 1: read-only study)

- The Flutter app (`apps/mobile`) now reads the live API: choose university, programme and year, then the
  current syllabus, its books, sections and study notes. English and Bangla, with separate interface and
  content language and a per-unit EN | Bangla switch, as on the website. Original-text Bangla is shown as an
  explanation, not a translation.
- The last 12 opened sections are kept on the phone and open offline; lists are cached for browsing; withdrawn
  sections are removed using the sync manifest. A missing language shows the other one with a notice.
- Two packages added: `http`, `shared_preferences`. No API, database, Render or web change.
- **Not compiled yet** (no Flutter SDK where it was written): first run is `flutter pub get`, `flutter analyze`,
  `flutter test` on a machine with Flutter. Bangla lines marked `// to review` need a Bangla speaker.
- Sign-in, bookmarks, notes and progress are later slices.

### Added (Google sign-in)

- **"Continue with Google"** on the sign-in and register pages (Firebase Authentication, Google provider, pop-up).
  A first-time Google account is sent to the profile page to choose university and level; a returning one goes
  home. Messages (English and Bangla) for a cancelled window, a blocked pop-up and an e-mail that already has a
  password account; a hint to open the page in Chrome/Safari when an in-app browser (Facebook, Messenger) refuses.
- Google confirms e-mail addresses, so staff invitations can be accepted with Google sign-in.
- **Needs a one-time setup in the Firebase console** (enable the Google provider, add the website address to the
  authorised domains): see `docs/GOOGLE_SIGN_IN.md`. No API, database, Render or dependency change.
- Tests: button flow for new and returning accounts, error messages, hidden when sign-in is not configured.

### Added (Academic CMS, Phase 9: hardening)

- **Request limits** (in the API, no new package): visitors who are not signed in are counted by network
  address (default 3000 reads/minute, a flood brake), signed-in users by their token (600 reads/minute), and
  changes (save, submit, publish, ...) 120/minute per user. Too many requests get a `429` with `Retry-After`.
  Reading never uses up the allowance for saving. Health checks and browser preflight are never limited.
  Tunable without code via `RATE_LIMIT_ANONYMOUS_PER_MINUTE`, `RATE_LIMIT_SIGNED_IN_PER_MINUTE`,
  `RATE_LIMIT_WRITES_PER_MINUTE` (0 = off) and `RATE_LIMIT_PROXY_HOPS` (default 1).
- **Protective response headers** on every API reply: `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`, a strict `Content-Security-Policy`
  (not on the development docs page), `Strict-Transport-Security` over https; the framework name header is removed.
- **Restore drill done** (2026-12-16, scratch PostgreSQL with all CMS tables, 230 study items, 284 revisions,
  287 audit events): full export -> restore into an empty migrated database -> export again, and `pg_dump` ->
  restore -> export: all three have the identical checksum. Written up with the exact commands, a weekly routine
  for now, and what is still missing, in `docs/BACKUP_AND_RESTORE.md`.
- `docs/SECURITY_POLICY.md` now lists what is enforced and what is not yet.
- No database migration. No new dependencies. Nothing in Google Cloud was touched.
- Tests: limiter and headers (unit), real-app 429 and header tests, plus the existing append-only audit-trail test.

### Added (Academic CMS, Phase 8: keeping devices up to date)

- **Fresh content on the next open.** Public reads (syllabus, study material) now tell browsers and apps to
  re-check with the server every time. An unchanged page costs only a tiny "304 not modified" answer, and a
  newly published edit shows on the next open without a new app release. Everything signed-in (`/me`,
  `/admin`, any request with a token) is marked "never store".
- **Sync manifest** (public): `GET /api/v1/sync/books/:id/manifest?known=id1,id2` lists the published sections
  of a book with the time each last changed. `known` is the list of section ids a device holds; the reply's
  `removed` names those that are no longer public (the "tombstones"). Only ids the device named are ever
  reported, so nothing about unpublished sections is revealed. Unknown or unpublished book: 404.
- Changing a section's publication status now also refreshes the "changed" time of the book's other
  sections, because their previous/next links change.
- **Website: last-read sections are saved on the device** (up to 12, public study text only; notes,
  bookmarks and progress are never saved). A saved copy opens at once; the server is always asked as well and
  its answer replaces the copy. Offline, the saved copy stays on screen with a notice ("You are offline… may be
  out of date", in English and Bangla). When the study centre of a book opens, saved sections that were
  withdrawn are removed from the device. A section that is no longer published is deleted from the device
  and not shown.
- No database migration. No new dependencies. The Android app is not built yet; it will use the same
  manifest.
- Tests: API checks for the manifest, 304, and cache headers; database test for the manifest and neighbour
  refresh; web tests for saving, offline reading, withdrawn sections and book checks.

### Added (Academic CMS, Phase 7: books and sections)

- **Structure screens** (Owner only): `/admin/structure` lists every course with its books; each book opens
  at `/admin/structure/book?id=`. The Owner can add a book (as a draft), edit its titles and details
  (author, publisher, edition, year, kind, description), add sections, edit section titles and subtitles,
  reorder sections with Up/Down, and change the publication status of a book or a section
  (Draft, In review, Approved, Published). Status changes ask for confirmation.
- **Courses, syllabus, universities and programs stay read-only** (verified official data). Nothing can be
  deleted; hiding something means setting it back to a non-published status. Editors get no structure editing.
- Stale-save protection: saving a book or section uses the version that was loaded; if someone else changed
  it meanwhile the save is refused with a clear message. Only changed fields are sent.
- Changing a book's or section's status also refreshes the "changed" marker students' apps use to notice updates.
- New API routes (Owner only) under `/api/v1/admin/structure`: `GET ""`, `GET books/:id`,
  `POST courses/:id/books`, `PATCH books/:id`, `POST books/:id/status`, `POST books/:id/sections`,
  `PATCH sections/:id`, `POST sections/:id/status`, `POST sections/:id/move`. Every change is written to the audit trail.
- No database migration. No new dependencies.
- Tests: permission matrix extended to the 9 new routes; database tests for create/edit/reorder, stale saves,
  audit events and what students can see; web tests for the two screens.

### Added (Academic CMS, Phase 6: the editorial team)

- **Team screen** (`/admin/staff`, Owner only): invite an editor by e-mail and choose what they may edit
  (whole courses or single books), change those places later, cancel an invitation, remove an editor, or
  switch a person's whole account off and on. Each person shows as Invited, Active, Switched off or Removed.
- **Safe activation.** An invitation changes nothing by itself. The person becomes an editor only when they
  sign in with the invited address AND the sign-in provider (Firebase) has confirmed that address, so
  nobody can claim an invitation by registering someone else's address first. Until then they can use the
  site as a student.
- **Immediate removal.** Removing an editor returns them to a plain student account at once and ends all
  their access; their past work stays in the history. The Owner account can never be changed, switched off
  or removed this way, and nobody can switch themselves off.
- Staff who are not yet active get a short "how to activate" page at `/admin`: send the confirmation
  e-mail, confirm it, then "Check my access again".
- New API routes (Owner only): `GET/POST /api/v1/admin/staff`, `GET .../staff/options`,
  `PUT .../staff/:id/scopes`, `POST .../staff/:id/revoke|disable|enable`. `GET /me` now also returns
  `emailVerified`. Every change is written to the audit trail (invited, accepted, places changed,
  removed, account switched off or on).
- The sign-in check now reads Firebase's `email_verified` flag.
- No database migration. No new dependencies.
- Tests: permission matrix extended to the 7 new routes; database tests for the whole life of an
  invitation (pending, unverified, wrong person, accepted, places changed, switched off and on, removed,
  invited again, Owner never touched); screen tests.

### Added (Academic CMS, Phase 5: Owner review, compare, publish and restore)

- **Review queue** (`/admin/reviews`, Owner only): versions waiting for a decision, oldest first; tabs for
  approved-not-yet-live, sent-back and drafts. The Owner's start screen shows counts and recent activity.
- **Review screen** (`/admin/review?id=...`): the version compared word by word with the version students
  see now (or with the one before it), added words marked green and removed words red, for English and
  Bangla alike. Decisions: **Approve and publish** (the default; asks for confirmation), Approve only,
  Start reviewing, Send back (a reason is required and the editor sees it), Publish (for approved
  versions), Take offline (the live version; the other language is not touched) and **Restore** for an
  earlier live version, which becomes a new published version (history is never rewritten).
- Each decision shows only the buttons that fit the version's status; the server checks everything again,
  and a refused decision shows the server's explanation.
- **Hide from students / Bring back** (archive) on the section screen, Owner only. Nothing is deleted.
- Owner links from each version in the editor's history to its review screen.
- Only the Owner reaches these screens; editors get a plain message and the API refuses them anyway.
- No API or database change (the Phase 3 routes were already complete). No new dependencies.

### Added (Academic CMS, Phase 4: admin screens and the editor)

- **Admin area at `/admin`** for signed-in Owner and Editor accounts (a link "Admin" appears in the
  header only for them). Students and signed-out visitors see a plain "no access" message; the API
  refuses them regardless.
- **Start screen:** the courses, books and sections you may work on, including ones not published yet,
  with a count of versions in progress. Editors see only what is assigned to them. New API route
  `GET /api/v1/admin/workspace` (covered by the permission matrix and the database workflow tests).
- **Section screen** (`/admin/section?id=...`): every part of the section (summary, quotation,
  question and answer, vocabulary ...), per language the live version and the working copy with a
  status badge. "Add a new part" creates a new part as a draft, hidden from students.
- **Editor** (`/admin/edit?section=...&item=...&lang=...`): English and Bangla tabs, only the boxes the
  kind allows (for example a Bangla quotation has only "Bangla meaning"). Save draft, Submit for review,
  Take back to draft / Edit again, Discard draft. Text is locked while a version waits, is reviewed or
  is approved. The Owner's reason is shown when a version is sent back. The live version and the full
  history (who did what, when) are shown for reference. Saving sends the loaded `updatedAt`, so two
  people cannot overwrite each other; a warning appears before leaving with unsaved changes.
- **No approve or publish buttons yet**: review, compare, publish and restore screens are Phase 5.
- Plain textboxes, no new dependencies. The admin interface is in English only.
- No database change.

### Added (Academic CMS, Phase 3: the admin API, no screens yet)

- **Routes under `/api/v1/admin/*`**, used by the admin screens of Phase 4. Students and the public API
  are unchanged.
- **Roles.** Every admin route needs a signed-in, enabled account whose role (read from the database on
  each request) is Owner or Editor. A route with no role rule answers 403 (deny by default). Owner-only:
  the review queue, dashboard, open/approve/reject/publish/approve-and-publish/withdraw/restore,
  archive/unarchive. Editors: read, create a unit, save a draft, submit, reopen, discard, history, compare.
- **Editor scope.** An editor reaches only the courses/books assigned to them (`StaffGrant` + `StaffScope`).
  Anything outside the scope, or revoked, answers 404 exactly like a missing id. Assigning editors comes
  with Phase 6; until then no editor has any scope.
- **Workflow as a table.** Draft → Submitted → In review → Approved → Published, plus reject/reopen,
  discard, withdraw and restore. A client can only ask for an action, never name a status; bodies carrying
  `status`, `authorId`, `reviewedById`, `reviewerName`, `origin` or `publishedAt` get 400. Each change is a
  conditional update in one transaction with its audit event, so two people acting at once cannot both win.
- **Drafts** need the `expectedUpdatedAt` of the copy being edited (409 if stale). Editors may change only
  drafts they wrote or last edited. Field rules per kind and language are checked on save and on submit.
- **Restore** copies an old live version into a new approved version and publishes it; history is never
  rewritten. Publishing updates the section's `contentUpdatedAt` so devices refresh.
- Disabled accounts are refused everywhere (403). CORS now allows POST.
- **Database:** one migration, `20261212100000_cms_units_without_legacy_text`, drops the
  `StudyItem_has_text` rule (legacy text columns must be non-empty). A new unit starts as an unpublished
  draft with no legacy text; the text rule now lives on `ContentRevision`. Students never read the legacy
  columns. No data changes.
- Tests: transition table, permission matrix over every route (found by reflection), and a database-backed
  workflow/scope suite (`cms-workflow.spec.ts`, runs in CI).

### Added (Academic CMS, Phase 2: two language settings and per-part switching for students)

- **Two independent settings.** The interface language (menus and labels, unchanged) and the new
  **study material language** (which language the material opens in). Signed in, the study material
  language is saved on the account (`PATCH /me` accepts `contentLanguage`; `GET /me` returns it). Signed
  out, it is kept in the browser and saved to the account at the next sign-in. A control at the top of
  every study screen sets it.
- **A small EN | বাং switch on each part** of the material (each summary, analysis, central idea,
  question and answer, quotation). It changes only that part; the choice is remembered on this device
  only, and going back to the default forgets it. The switch appears only when both languages are
  published for that part.
- **"The Bangla version is not available yet."** When the language asked for is not published, the other
  language is shown with this notice (in the interface language), never an empty block. Nothing is
  machine-translated.
- **Original text:** in guided reading, one switch on the whole Original Text block shows the section's
  linked Bangla explanation, labelled "Bangla explanation (not a translation)". The English original
  stays the authoritative text. Quotations stay in their original language; only the meaning switches.
- **Visible change for students:** summaries, analyses and central ideas that exist in both languages
  used to show English and Bangla one after the other. They now show one language at a time, with the
  switch. Vocabulary is unchanged (each entry already shows the word, its Bangla and English meaning).
- Bangla interface strings added in this phase are a first draft and need review by a Bangla-speaking
  academic reviewer.
- `/me` now reports roles `EDITOR` and `OWNER` in its documented type.
- No database change; nothing about publication, revisions or permissions changed.

### Added (Academic CMS, Phase 1: revisions, roles and the audit trail)

- Migration `20261203100000_cms_revisions` (expand-only: nothing dropped or rewritten, the running API
  keeps working while it is applied): roles `OWNER` and `EDITOR`; `User.contentLanguage` and
  `disabledAt`; `ContentRevision` (one row per study unit, language and version, with its own status,
  reviewer and history), `ContentEvent` (append-only audit trail, enforced by a database trigger),
  `StaffGrant` and `StaffScope`; `StudyItem.supportsItemId/archivedAt/contentUpdatedAt`,
  `BookSection.contentUpdatedAt`. Existing study content is copied into revisions: items of PUBLISHED
  sections become PUBLISHED version 1, all others DRAFT version 1 (reviewer "Md Rakib" only for The
  American Scholar, which he published himself; the earlier publication date is not recorded and is
  left empty). The database itself refuses a second PUBLISHED version or a second open working copy per
  unit and language.
- The public study API now reads only PUBLISHED revisions. The fields the website uses are unchanged;
  every unit also carries `languages.en` / `languages.bn` (text, note, version) and `supportsItemId`.
  A unit with no published revision is not shown. Rehearsed on a copy of production-like data: the API
  output is identical before and after (34 responses), and identical when the content is loaded fresh.
- `pnpm db:make-owner -- you@example.com`: the only way to create an Owner (the account must have signed
  in once). Written to the audit trail.
- **Changed workflow:** `pnpm db:load-content` now turns new or changed study text into DRAFT revisions
  and never changes text that is already published; `pnpm db:publish-study` publishes those imported
  drafts (recording the reviewer and writing the audit trail). A correction in a content file therefore
  needs `db:publish-study` before students see it.
- Known limit: `db:export-content --content-only` is refused while revisions reference staff accounts
  (it says so and asks for a full export). Full exports and restores are unchanged and were retested
  with the new tables.
- Database rule tests (`src/cms-database.spec.ts`, run in CI's database job) and unit tests for the
  public shaping. Nothing in the admin API, editor or student language switch exists yet (Phases 2-6).

### Added (backup foundations script - for review, NOT run)

- `infrastructure/backup/setup-foundations.sh` and its README: the reviewable script for build step 2 of the
  backup architecture (private Singapore bucket, Cloud KMS key, three service accounts, least-privilege
  access, lifecycle and audit logs). It works only on the project `ehp-backups`, refuses the application's
  Firebase project, checks that only the two owner accounts have access and that billing is linked, shows a
  plan by default, and creates nothing until the owner runs it with `--apply` and types the project ID.
  Nothing has been created in Google Cloud. `BACKUP_ARCHITECTURE.md` records that an organization exists and
  the owner's decision that the break-glass account is project-only.

### Added (backup setup checklist)

- `docs/BACKUP_SETUP_CHECKLIST.md`: the prerequisites the owner completes by hand (account protection,
  break-glass account, password-manager and offline records, Google Cloud project and budget alert) before
  any backup infrastructure is built. The owner's eight decisions are recorded in `BACKUP_ARCHITECTURE.md`
  and ADR 0010. Still design and documentation only: nothing has been created or automated.

### Added (production backup architecture - design only)

- `docs/BACKUP_ARCHITECTURE.md` and ADR 0010: the proposed production backup system (private Google Cloud
  Storage bucket in a separate project, Cloud KMS envelope encryption, nightly jobs with automatic
  verification, least-privilege access, recovery procedure and kit, cost estimate, restoration test plan).
  **Nothing has been created or automated**; it waits for the owner's review. `BACKUP_AND_RESTORE.md` now
  points to it.

### Added (Phase 0 of the Academic CMS: decisions, export and restore)

- ADR 0008 (Academic CMS and section-level bilingual content) and ADR 0009 (roles, permissions and
  enforcement of the approval rules), recording the owner's approval in principle and his decisions.
  Nothing else is implemented yet: no migration and no change to the website or API.
- `pnpm db:export-content` (full JSON export with per-table checksums; `-- --content-only` leaves out
  students' data) and `pnpm db:restore-content` (restores into a migrated database in one
  transaction, refuses without `--confirm-database <name>`, verifies every table against its checksum
  before committing). `scripts/restore.sh` restores a `scripts/backup.sh` dump into an empty
  database. `docs/BACKUP_AND_RESTORE.md` has the procedure, the test results and the plan for
  automated off-site backups. Tested on a scratch PostgreSQL database; 22 new unit tests.

### Added (second study book: Tradition and Individual Talent) and justified reading text

- NU Masters 311111 (Prose), "Tradition and Individual Talent" (T. S. Eliot): 3 sections (Eliot's
  Parts I-III) loaded as **DRAFT** from the two supplied PDFs - 21 original-text paragraphs (checked
  word for word against the full-text PDF), Bangla explanations, summaries, central ideas, 9
  quotations with Bangla meaning, 9 terms (as Vocabulary), critical analysis and 35 practice
  questions without answers. Sources and SHA-256 in
  `academic-content/literature/tradition-and-the-individual-talent/`, with reviewer points (the first
  quotation is not Eliot's exact wording). Publish after review with
  `pnpm db:publish-study -- "Tradition and Individual Talent" --reviewed-by "Name"`.
- Study reading text is now justified (straight right edge), English with hyphenation and Bangla
  without; verse and epigraphs keep their line breaks and are not justified. All study buttons share
  one height, and a lone action button spans the full row.

### Added (free-tier online hosting)

- `render.yaml` (Render Blueprint: API + static website), `docs/DEPLOYMENT.md` step-by-step guide with
  Neon and Firebase, ADR 0007. `next.config.ts`: `STATIC_EXPORT=true` builds the website as a static
  site without a sub-path (the GitHub Pages build is unchanged).

### Added (first study material: The American Scholar)

- NU Masters 311111 (Prose), "The American Scholar" (Emerson): 5 sections loaded as **DRAFT** from the
  two supplied PDFs - original text (46 paragraphs, checked word for word against the full-text PDF),
  Bangla explanations, summaries, central ideas, quotations with Bangla meaning, critical analysis
  and 25 practice questions. Sources and SHA-256 in `academic-content/literature/the-american-scholar/`.
- The notes are unattributed and unofficial, carry no written answers and no vocabulary; none were
  invented. Questions show "No answer has been added yet."
- `pnpm db:publish-study -- "The American Scholar" --reviewed-by "Name"` publishes a book's draft
  sections after review (a reviewer name is required). Re-loading content never changes status.

### Changed (study centre layout)

- Syllabus book list: the "View Details" button is replaced by "Study centre".
- Resource options are a wrapped, equal-size grid (no side-to-side scrolling) and are no longer shown
  on the My Notes page; all study buttons share one height. Study centre back link returns to the
  syllabus.

### Added (study centre)

- Study centre for a book (mobile first, navy header, bottom navigation): resource tiles in the
  approved pastel colours, structure list, reading progress, guided section-by-section reading with
  resource tabs (original text, Bangla explanation, summary, analysis, quotations, Q&A, vocabulary,
  central ideas), bookmarks, personal notes, previous/next and completion. Pages `/study`,
  `/study/resource`, `/study/read`; the book page links to it when study material exists.
- Database: `BookSection`, `StudyItem`, `Bookmark`, `StudyNote`, `SectionProgress`, `Book.genre`
  (migration `20261125100000_study_content`). API: `/books/:id/sections`, `/sections/:id`,
  `/books/:id/resources/:kind`, `/me/study/...`.
- No real study content is included. A clearly labelled development sample
  (`pnpm db:load-sample`, never in production) lets the screens be tried in the Codespace.
- Fixed: CORS now allows `DELETE`.

### Changed

- Home page: removed the Bangla title line; mobile layout reworked (single-column header, scrollable
  menu, 44px tap targets, hidden illustration on phones).

- Scope update: NU and DU are supported from launch. The per-department `AcademicYear` table is
  replaced by five shared `AcademicLevel` rows; new `AcademicProgram` and `ProgramLevel` tables;
  `Syllabus` now belongs to one university, program, level and session (composite foreign keys keep
  them consistent). New migration `20261122100000_multi_university_levels` (the first migration is
  unchanged). API: `/academic-years` replaced by `/academic-levels`; new `/academic-programs`;
  syllabus filters changed. Verification now requires an official university source document.
  `CLAUDE.md`, SRS, master document, database docs and ADR 0003 updated.
- Fifth shared level renamed to "Masters Final" (code `MASTERS_FINAL`) via a new migration.
- `academic-content/syllabus/` reorganised to `<university>/<session>/<program>/<level>`; the DU
  folder holds only a README.

### Changed

- NU English Masters 2013-2014 is now **Verified** (owner confirmed the transcription; recorded in
  `SyllabusVerification`) and five misspelled names were corrected with the owner's approval
  (the stored original document keeps the printed spellings).
- NU English Honours "2024-2025" subject list is **hidden** (courses DRAFT, syllabus not current):
  the official NU First Year 2024-2025 syllabus (nu.ac.bd, published 2025-11-12) lists different
  courses (e.g. 219901 History of Bangladesh: Language, Culture and Identity, 219903 ICT, 219904 ICT
  Lab) than the secondary-website list that had been loaded. Waiting for the official documents.

### Added

- NU English Honours **Second Year 2024-2025** loaded from the official NU PDF (10 papers, 850 marks /
  34 credits; class hours and 55 English-language books for the 6 detailed papers). First and Second
  Year are now marked **Verified** on the owner's instruction (`zz-verification.sql`); 3rd and 4th
  Year stay hidden and unverified.

- NU English Honours **First Year 2024-2025** loaded from the official NU PDF (10 courses with credits,
  marks, class hours and 65 listed books), shown as "Not yet verified"; original stored with SHA-256.
  Years 2-4 stay hidden until official documents are supplied.

- NU English Masters (one-year), Masters Final, session 2013-2014 : 9 papers
  with credits (total 32) and class hours, and the 34 texts listed in the detailed syllabus as the
  book list. Source is the OFFICIAL NU syllabus document, stored with its SHA-256 under
  `academic-content/syllabus/national-university/2013-2014/english-masters/masters-final/`. Loaded as
  `UNVERIFIED` until a named reviewer compares it with the original. Not assumed to apply to later
  sessions: the syllabus page now shows the session. New optional `Course.classHours` (migration
  `20261124100000_course_class_hours`). Marks are not stated in the document and stay empty.

- NU English Honours 2024-2025 subjects (names and codes only): 8 + 7 + 8 + 9 = 32 courses for
  Honours 1st-4th Year, loaded by `pnpm db:load-content` from
  `database/prisma/content/nu-english-honours-2024-2025.sql`. Source: a list from the
  janteparo.com website supplied by the owner - NOT an official NU document - so every syllabus
  version is `UNVERIFIED` and the source is recorded as `OTHER`. Credits, marks and books are not
  loaded (not provided). The owner chose to show these to students labelled "Not yet verified".
  The Codespaces script now runs `db:load-content` after the seed.

- Syllabus page redesigned to the owner's mockup: breadcrumb, university banner (initials badge,
  no logo), tabs (Syllabus & Book List, Course Details, Study Resources), syllabus overview, book list
  with course filter and "View Details". Phone menu (hamburger). Sample names, authors, publishers,
  credits and marks from the mockup are NOT used; only real database content is shown.
- `scripts/apply-patch.ps1`: applies the newest patch, commits and pushes from any folder.

- Student journey (ADR 0005): choosing a level on the home page opens `/syllabus` (university,
  department, program, level, current syllabus version, courses, book list); choosing a book opens
  `/book`. New tables `Course` and `Book` with a `PublicationStatus` (Draft, In review, Approved,
  Published) - migration `20261123200000_courses_and_books`. New read-only API: `/courses`,
  `/books` (published content only). No courses or books are loaded: the pages show honest empty
  states until verified content is added.
- Step 2 shows the department ("Department of English") under the program choices.

- Authentication and student profile (ADR 0004): email + password sign-in through Firebase
  Authentication (Firebase Auth Emulator for development; no Firebase account needed now). API:
  `GET /me`, `PATCH /me`, `PUT /me/profile` behind a bearer ID token. New migration
  `20261123100000_users_and_student_profiles` (`User`, `StudentProfile`). Website: `/register`,
  `/login`, `/profile`. `scripts/codespaces-dev.sh` now also starts the emulator. Bangla strings are
  a first draft and need review.

- Development seed (`pnpm db:seed`, `database/prisma/seed/universities.sql`): names only - NU, DU,
  "Department of English", English Honours (4 years) and English Masters (1 year) programs linked to
  their shared levels. Idempotent; no syllabus, course, session or Bangla data. Plus
  `scripts/codespaces-dev.sh` to run the stack in a Codespace.

- Website home page (owner-approved layout): navy header, hero, step cards for university -> program -> level (English first, Bangla switch),
  selector fed by the API, with honest empty/not-connected states and verification badge. No
  university, course or syllabus is hardcoded; the static GitHub Pages preview shows the
  "not connected" notice because it has no API.

- `Syllabus.isCurrent` flag (migration `20261122130000_current_syllabus_version`): at most one current
  version per program, level and session (partial unique index); `GET /syllabuses?isCurrent=true`.
  Setting it is a write operation and waits for the admin module.

- GitHub Actions CI (quality checks + migration/schema drift check); VS Code and Codespaces dev
  container configuration.

- Module 1 - Academic structure: Prisma models + migration, read-only API for universities,
  departments, academic years, academic sessions and syllabuses, and the tested syllabus verification
  rule (source document required). No data seeded.

- Project foundation: pnpm monorepo, NestJS API (health endpoints, Swagger, validated config),
  Next.js placeholder, Flutter placeholder sources, shared types package, Prisma 7 configuration
  without models, Docker development stack, `.env.example` templates, test configurations.
- Repository layout aligned with the approved structure (`backend/`, `database/`,
  `academic-content/`, `ai-services/`, `infrastructure/`, `scripts/`).
