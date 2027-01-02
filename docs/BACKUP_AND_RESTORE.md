# Backup and restore

Why this matters: once professors edit academic material inside the app (ADR 0008), the database
holds the **only copy** of that work. The free Neon/Render setup (ADR 0007) is for trying the
platform. **Before real professors and students depend on it, the automated backups in
"Plan" below must be in place and a restore must have been practised.**

## What exists now (tested on a scratch database)

| Tool                     | What it makes                                                                                                                                                     | Restores into                                                              | Use it for                                                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `pnpm db:export-content` | One readable JSON file with a checksum per table. Default = **full** (content, review history and students' data). `-- --content-only` leaves out students' data. | A database that already has the same migrations. `pnpm db:restore-content` | A portable copy you can open, compare and check; moving content between databases. |
| `bash scripts/backup.sh` | A complete `pg_dump` file (`database/backups/*.dump`).                                                                                                            | A new, empty database. `bash scripts/restore.sh`                           | The complete safety copy (structure + data + migration history).                   |

Both are read-only on the source database. Files are written to `database/backups/` (git-ignored,
file mode 600). **A full export or dump contains students' emails and notes: keep it private, never
commit or share it.** Never paste the connection string into chat; set it only in your own terminal.

### Make a backup (Codespace terminal)

```bash
export DATABASE_URL='<your Neon direct connection string>'   # not the -pooler one
pnpm db:export-content                 # full JSON export
pnpm db:export-content -- --content-only
bash scripts/backup.sh                 # complete pg_dump
```

Then download the file from `database/backups/` (right-click -> Download) and keep it somewhere
private, outside GitHub.

### Restore (always into a NEW database first)

1. Create an empty database (a new Neon branch or database). Never restore over the live database as a first step.
2. **pg_dump file:** `RESTORE_DATABASE_URL='<new database url>' bash scripts/restore.sh <file.dump> <new-database-name>`
   It runs in one transaction; if anything already exists or fails, nothing is changed.
3. **JSON export:** point `DATABASE_URL` at the new database, run `pnpm db:migrate:deploy`, then
   `pnpm db:restore-content -- <file.json> --confirm-database <new-database-name>`
   - The migrations of the database must equal those in the file, or it refuses.
   - You must type the target database name (`--confirm-database`), or it refuses.
   - Every table is read back and compared with the file's checksums **before** the transaction is
     committed. Any difference (or any error) cancels everything.
   - A freshly migrated database already has the 5 shared academic levels; they are accepted (and refreshed) automatically.
   - Other existing data in a table is refused unless you add `--replace`. `--replace` empties the
     tables in the file first, and PostgreSQL refuses if other tables (for example students' data)
     still depend on them, so a content-only file can never silently wipe students.
4. Check the website/API against the restored database, then switch `DATABASE_URL` on Render to it.

**Since CMS Phase 1:** revisions, events and staff grants refer to staff accounts, so
`-- --content-only` is refused with a clear message (it cannot leave the `User` table out). Use the
default full export, which includes everything and is retested with the new tables. A content-only
export that keeps staff accounts but not students can be added later if it is needed.

### What was tested (2026-11-27, throwaway PostgreSQL 16, all migrations applied)

Source: 2 universities, 55 courses, 8 sections, 230 study items (Bangla included), 1 student note.

- Full export -> restore into a freshly migrated empty database -> export again: **identical checksum**.
- Bangla text in the restored database is byte-identical (checked by hash).
- Restoring again onto identical data works; onto damaged data it refuses; with `--replace` it repairs
  and the result is identical again.
- Refused, and nothing changed: no confirmation, wrong database name, tampered file (checksum),
  damaged row count, different migrations, content-only `--replace` over a database with students,
  an invalid row with valid checksums (rolled back; the target stayed as before).
- Content-only export contains no student tables and restores into a fresh database.
- `pg_dump` -> `restore.sh` into a new database -> export: **identical checksum**; wrong or missing
  name refused; a second restore into the now non-empty database fails without changing it.
- 22 unit tests cover the checks (`backend/api/src/backup-core.spec.ts`).

Not tested: a real Neon database (the same commands apply; Neon's pooled connection string must not be used).

## Restore drill, 2026-12-16 (CMS Phase 9)

Done on a scratch PostgreSQL 16 holding everything the app has now (all CMS tables: 22 tables, 230 study
items incl. Bangla, 284 revisions, 287 audit events; no student rows). Nothing real was touched.

1. `pnpm db:export-content` (full) -> checksum `637e8a08...487b`.
2. A new database with the same migrations and no data; `pnpm db:restore-content -- <file> --confirm-database <name>`
   -> "Restored 22 tables ... verified every table against its checksum".
3. Exported the restored database again: **every table's row count and checksum identical**.
4. `bash scripts/backup.sh` (pg_dump) -> `bash scripts/restore.sh` into a new empty database -> exported again:
   **identical** checksum. The append-only audit trail (database trigger) did not get in the way of either restore.

Not covered, and still required before real users: a restore of the real Neon database into a new Neon branch,
the time it takes with the owner's own computer, and the off-site automatic copies (next section).

### Routine until the automatic system exists (owner, about 5 minutes)

- **After every session in which anything is approved or published, and at least once a week:**
  `pnpm db:export-content` and `bash scripts/backup.sh` (Codespace terminal, direct Neon connection string,
  never pasted into chat), then download both files from `database/backups/`.
- Keep the last 4 weekly sets and one monthly set in a private place outside GitHub (an encrypted drive or your
  password manager's file storage). Delete older ones: they hold students' e-mails and notes.
- **Monthly drill (10 minutes):** make a new empty Neon branch/database, run steps 2 to 3 of the restore
  procedure above against the newest file, and check one published text on the restored copy. Write the date
  and result in the changelog. A backup you have never restored is not a backup.
- Before any database change (a migration, a bulk load): make a fresh set first.

## Plan: dependable automated backups (designed, NOT implemented)

The owner has decided (2026-11-27): encrypted nightly backups to a private Google Cloud Storage bucket in a
separate Google Cloud project, keys in Google Cloud KMS, a paid database before real users, and no
automation until the design is reviewed. The full design (architecture, access permissions, recovery
procedure, cost estimate, restoration test plan, open decisions) is in
[`BACKUP_ARCHITECTURE.md`](./BACKUP_ARCHITECTURE.md), recorded as
[ADR 0010](./adr/0010-production-backup-architecture.md).

Until that system is built, passes its tests and is signed off by the owner, the free-plan warning at the top
of this page applies: make a backup yourself (`pnpm db:export-content` and `bash scripts/backup.sh`) before
any change to the database, and do not rely on the free Neon history (6 hours).

## Deleting the old study material (`pnpm db:delete-old-content`)

Removes every reading section that was not written in the Content Studio, with its text in both languages, and the questions in the question banks. It also removes what students saved on those sections (notes, bookmarks, reading progress). Books, subjects, users, writer profiles, Studio sections and the audit trail stay.

1. Dry run (changes nothing): `pnpm db:delete-old-content`
2. Full backup: `pnpm db:export-content` (note the file it prints)
3. Delete: `pnpm db:delete-old-content -- --apply --backup <file>`, then type `DELETE OLD CONTENT` when asked.

The command refuses without a full backup that matches the database and is less than 2 hours old. To undo, use `pnpm db:restore-content` with that backup file. Do not run `pnpm db:load-content` afterwards: it loads the old content files again.
