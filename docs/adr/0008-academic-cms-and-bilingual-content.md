# ADR 0008 - Academic CMS and section-level bilingual content

Status: **approved in principle by the owner on 2026-11-27. Phase 0 only is authorised** (this ADR,
ADR 0009, the content export/restore commands). No migration or application change has been made
for it. Phase 1 starts only after the owner has reviewed the Phase 0 deliverables.

The full proposal (with the verified code findings) is `CMS_AND_BILINGUAL_PLAN.md` in the project
documents. This ADR records the decisions and the owner's clarifications.

## Context

Verified in the code at the inspected state (content identical to commit `bdd2d1a`; on GitHub it is
`02e76b3`, the same files with different commit hashes because patches were applied as new commits):

- Only `UserRole.STUDENT` exists. `backend/api/src/admin` and `content-reviews` are empty; the admin
  pages of the website are placeholders.
- `StudyItem` keeps English and Bangla text in one row, and only the **section** has a publication
  status. English and Bangla cannot be reviewed or published separately, and editing overwrites text.
- `publish-study` requires a reviewer name but only prints it; no review record exists.
- The website uses the interface language to choose the content language (the two are coupled).
- No ETag/caching/sync, no rate limiting, and the free hosting has no dependable backup.

The owner wants to manage all academic material without code, authorise professors, keep final
control over what students see, and have English and Bangla linked but independent.

## Decisions

1. **Stable unit, revisions per language.** `StudyItem.id` becomes the stable content ID. A new
   `ContentRevision` table holds one row per (unit, language, version) with its own status, author,
   reviewer, comment and timestamps. No duplicate unrelated materials; English and Bangla are linked
   by the unit id.
2. **Independent languages (owner requirement 7).** A revision belongs to exactly one language.
   Submitting, rejecting, editing, approving, publishing, withdrawing or restoring one language never
   reads or writes the other language's revisions. The database enforces one PUBLISHED revision and
   one open working copy **per (unit, language)** (partial unique indexes). Example: English Critical
   Analysis published, Bangla version rejected: students keep seeing the published English text.
   Tests in Phase 3 assert this for every transition.
3. **History is never overwritten.** Publishing adds a new row and marks the previous published one
   `SUPERSEDED`. Every transition is an append-only `ContentEvent`. Restoring an old version creates a
   new revision with the old text, then publishes it.
4. **Workflow:** Draft -> Submitted -> In review -> Approved -> Published; Rejected -> feedback ->
   editor reopens and revises -> resubmitted. **"Approve & Publish" is the default Owner action;
   "Approve Only" is also offered for content to be published later** (owner decision 3). The server
   owns the state machine (ADR 0009).
5. **Original text (owner decision 1).** Switching an original literary text to Bangla shows its
   linked **Bangla explanation**, labelled as an explanation and not a translation. The English
   original is preserved and authoritative. Link: `StudyItem.supportsItemId`.
6. **Two language settings.** Interface language (existing `User.preferredLanguage`) and Academic
   Content Language (new `User.contentLanguage`). Neither changes the other. Every content unit has
   its own EN | Bangla switch; the choice for one unit never changes the others. The API returns both
   published languages of a unit so switching is instant and works offline.
7. **Missing Bangla:** show the English text with a visible "Bangla not available yet" notice. Never an
   empty block, never an unreviewed or machine translation. AI drafts, if ever used, enter only as
   `DRAFT` with origin `AI_DRAFT`.
8. **Terminology (owner decision 6).** User-facing and admin text says **"Academic Texts"**, not
   "books". The platform will hold essays, poems, novels, short stories, plays, literary criticism and
   other materials. The existing `Book` table is reused internally for now (it already has `genre`);
   a `kind` column and the renaming of API paths are decided when Phase 1 is designed in detail. The
   current student pages keep their wording until then.
9. **Structure editing (owner decision 2).** Only the Owner manages universities, programs, levels,
   courses, syllabuses, Academic Texts and their structure. Professors edit only assigned materials.
10. **Editor (owner decision 4).** A simple, secure formatted editor without new dependencies:
    headings, paragraphs, lists, quotations, bold/italic, verse line breaks, and a student preview that
    uses the same renderer as the student pages. Content is stored as a restricted Markdown subset and
    never rendered as raw HTML.
11. **Sync.** Website and Android app use the same public API; no content is bundled in either.
    `BookSection.contentUpdatedAt`, a manifest endpoint, ETags and tombstones for withdrawn content.
12. **Backups (owner decision 5).** Before real professors and students depend on the system there
    must be dependable automated backups and a **tested** restore procedure.
    `docs/BACKUP_AND_RESTORE.md` records the plan; the export/restore commands are delivered in
    Phase 0 and were tested on a scratch database.
13. **Safe database changes.** Expand -> migrate -> contract; only new migrations; the Phase 1
    migration must be rehearsed on a restored copy of the real data and a before/after comparison of
    the public API must be identical.

## Phases

0 ADRs + export/restore (this) | 1 migration and public API reads revisions | 2 student bilingual UI |
3 admin API and permissions | 4 admin web and editor | 5 Owner review, diff, publish, restore |
6 staff management | 7 structure editing (Owner only) | 8 sync/offline | 9 hardening.

## Consequences

- More tables and a stricter write path; in return full history, audit and independent languages.
- Free hosting remains suitable only for trying the CMS until backups are in place (decision 12).
- Until Phase 1, nothing changes for students or for the existing content commands.

## Phase 1 implementation notes (2026-12-04)

Built as designed, with these deliberate details:

- `ContentRevision.text` and `note` are both nullable (at least one must be present). Existing Bangla
  quotation meanings have no Bangla text, only a note, and must be reproduced exactly.
- The "one open working copy" index covers DRAFT, SUBMITTED, IN_REVIEW, APPROVED and REJECTED (the plan
  left APPROVED out), so an approved-but-unpublished revision cannot be branched by a second draft.
- Imports: content SQL files still write the staging columns on `StudyItem`; `ehp_sync_import_revisions()`
  (called by `db:load-content`) turns new or changed staging text into DRAFT revisions, refreshes an
  unpublished import draft in place, never overwrites someone's open working copy and never touches
  published text.
- `supportsItemId` exists but is not populated: the existing Bangla explanations are written per section
  and are not aligned to original-text paragraphs. Phase 2 decides how a section-level link is shown.
- `disabledAt` is stored but not yet enforced; the guard that enforces it arrives with Phase 3.

## Phase 2 implementation notes (2026-12-10)

- The two settings are separate in code as well as on screen: `useLanguage` (interface) and
  `useContentLanguage` (study material). The study components take the interface language only for
  labels; which language a part shows comes from the content-language context.
- A part's own choice is stored per content ID (`StudyItem.id`) in the browser only, never on the
  server, so no extra personal data is kept. Choosing the current default again removes the override.
- Fallback rule, in one place (`Unit` in `StudyItems.tsx`): show the language asked for; otherwise the
  other one with a notice; show the per-part switch only when both exist.
- Original text: `supportsItemId` stays unset (the explanations are written per section). The link is
  made at section level instead: the Original Text block of a section switches to that section's Bangla
  explanation items. It is offered only in guided reading, where both are loaded together; the
  all-sections resource page keeps the separate Bangla Explanation resource.
- Open for the Owner: with a Bangla default, the Original Text block opens on the Bangla explanation
  (as the plan says: each part starts in the default language). If he prefers the English original to
  always open first, it is a one-line change.

## Phase 3 implementation notes (2026-12-12)

- Admin API only; no screens. Auth is the existing Firebase guard plus a deny-by-default `RolesGuard`
  (`@Roles('OWNER' | 'EDITOR')`); the role is re-read from the database on every request.
- Out of scope or missing → 404; wrong role → 403. Editors must have written or last edited a draft to
  submit, reopen or discard it.
- The state machine is the `TRANSITIONS` table in `admin/revision-rules.ts`; all changes are conditional
  updates plus a `ContentEvent` in one transaction (409 on a lost race, including unique-index hits).
- Migration `20261212100000_cms_units_without_legacy_text` removes `StudyItem_has_text` so a new unit can
  exist as a draft before it has any published text.
- Endpoints: GET `admin/sections/:id`; POST `admin/sections/:id/units`; PUT
  `admin/units/:id/revisions/:lang`; GET `.../history`; GET `admin/revisions/:id` and `/compare`; POST
  `admin/revisions/:id/{submit,reopen,discard}`; Owner only: GET `admin/dashboard`, `admin/reviews`; POST
  `admin/revisions/:id/{open,approve,reject,publish,approve-and-publish,withdraw,restore}` and
  `admin/units/:id/{archive,unarchive}`.

## Phase 4 implementation notes (2026-12-12)

- Static-export friendly like the rest of the site: query-string routes `/admin`, `/admin/section`,
  `/admin/edit`, wrapped in `AdminGate` (a convenience only; the API enforces roles and scope).
- One added API read, `GET admin/workspace`, so editors can find unpublished sections they are
  assigned to (the public API lists published material only).
- The form's field rules (`lib/adminRules.ts`) mirror the server's `fieldRule` only to show the right
  boxes; the server validates everything again.
- Editors can act only through the editor routes; the screens contain no approve/publish control.
  The Owner uses the same editor in Phase 4; review tools are Phase 5.

## Phase 5 implementation notes (2026-12-12)

- Screens only; they call the Phase 3 Owner routes. The comparison is `lib/textDiff.ts` (word-level
  longest-common-subsequence, no dependency; very long texts fall back to "all replaced").
- Which buttons show is `ownerActions(status, hasBeenLive)`; a discarded draft (never live) cannot be
  restored, matching the server's `canRestore`.
- Approve-and-publish and publish ask for confirmation because students see the change immediately.

## Phase 6 implementation notes (2026-12-14)

- `StaffGrant` + `StaffScope` (Phase 1 tables) are now managed through `StaffService`. Grants are stored
  with a lower-cased e-mail; one active grant per address is enforced by the existing partial unique index.
- Activation lives in one place, `UsersService.claimInvitation`, called from `GET /me` and from the roles
  guard. It requires `email_verified` from the token, an exact (case-insensitive) address match, and a
  plain student account; it never touches an Owner. A revoked grant is never claimed.
- Revoking sets `revokedAt` and returns the user to STUDENT in one transaction (unless another active
  grant exists). Scope checks already ignore revoked grants, so access ends on the next request.
- Open point: the e-mail confirmation message is sent by Firebase's default template; wording and
  sender can be customised in the Firebase console later.

## Phase 7 implementation notes (2026-12-16)

- `StructureService` edits `Book` and `BookSection` only, Owner only (`assertOwner` in every method, plus
  `@Roles('OWNER')` on the controller). Courses and everything above them are not writable through the API.
- Clients can never set `status`, `sequence`, `courseId` or `isSample` through PATCH (unknown fields are
  rejected); status changes use their own route, ordering uses `move`.
- Reordering swaps the two neighbours' sequence numbers via a temporary large number, because of the
  `BookSection_sequence_positive` CHECK and the unique (book, sequence) index.
- Status changes and edits bump `contentUpdatedAt` so the later sync phase (8) can detect them.
- Students still see a section only when the section, its book and its course are all PUBLISHED.
- No migration was needed. Deleting is intentionally not offered.

## Phase 8 implementation notes (2026-12-16)

- `cacheHeaders` (global middleware): public GET/HEAD get `Cache-Control: public, no-cache`; `/me`, `/admin`,
  any request with an `Authorization` header and every non-read get `private, no-store`. Express already adds
  weak ETags and answers `If-None-Match` with 304; there is a test for it. Note: `fetch()` adds
  `Cache-Control: no-cache` itself when a script sets `If-None-Match` by hand, which disables 304; browsers'
  own revalidation does not, and the site does not set that header by hand.
- The manifest takes the device's own ids (`known`, at most 500) and returns the ones no longer public, instead
  of a server-side list of withdrawn ids. This keeps unpublished section ids private and needs no tombstone
  table. Archived units and withdrawn revisions already bump the section's `contentUpdatedAt` (Phase 3/5), so
  they show as a changed section.
- Web storage is `localStorage` (no dependency, up to 12 sections), not a service worker or IndexedDB. It
  covers "open the last sections without a connection". A real offline book download (all sections, both
  languages, images later) belongs with the Android app's local database and can use the same manifest.
- Honest limit: content withdrawn while a device is offline cannot be recalled from it until the device next
  reaches the server.

## Phase 9 implementation notes (2026-12-16)

- Request limits and protective headers are small hand-written Express middleware (`common/rate-limit.ts`,
  `common/security-headers.ts`) instead of `@nestjs/throttler` and `helmet`: the behaviour needed is short and
  fixed, and the plan's "no new dependency unless needed" rule held. The decision can be revisited if the API
  is scaled to several instances (then a shared store is needed anyway).
- Client address: taken `RATE_LIMIT_PROXY_HOPS` entries from the right of `X-Forwarded-For`, because Render
  appends to what the visitor sent and the left side is forgeable. Whether Render adds one or more hops was not
  verifiable from the sandbox, so anonymous limits are deliberately high and can be switched off by setting 0.
  Signed-in limits use a hash of the token, not the address.
- Rate limiting runs before authentication, so a flood of bad tokens is also stopped.
- Audit-trail review: the append-only trigger and its test already existed (Phase 1). Every Phase 3 to 7
  mutation writes an event in the same transaction; there is a test for each phase. No change was needed.
- Backup: restore drill passed (see `docs/BACKUP_AND_RESTORE.md`); the automatic off-site system stays paused
  on the Google billing account and was not touched.
