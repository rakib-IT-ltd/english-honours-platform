// Permanently deletes the OLD study material: every reading section that was not written in the
// Content Studio, with its English and Bangla text, and the questions in the books' question banks.
// Books, subjects, syllabuses, writer profiles, users and the Studio's own sections are not touched.
//
// Usage:
//   pnpm db:delete-old-content                          DRY RUN: only prints what would be deleted.
//   pnpm db:delete-old-content -- --apply --backup <file>
//        deletes, but only (1) with a fresh full backup made by `pnpm db:export-content` (the file must
//        describe the database exactly as it is now) and (2) after you type the confirmation phrase.
//
// Deleting a section also deletes what students saved on it: their notes, bookmarks and reading
// progress (the database removes them together with the section). The audit trail (ContentEvent) is
// append-only and stays. Needs DATABASE_URL. Undo = `pnpm db:restore-content` with the backup file.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import pg from 'pg';
import { parseArgs } from './lib/backup-core.mjs';

try {
  process.loadEnvFile();
} catch {
  // no .env file - rely on the process environment
}

export const PHRASE = 'DELETE OLD CONTENT';
const MAX_BACKUP_AGE_MS = 2 * 60 * 60 * 1000;

/** A reading section written in the Content Studio: not a question bank and holding a NOTES unit. */
const STUDIO_SECTIONS = `
  SELECT s.id FROM "BookSection" s
  WHERE s."isQuestionBank" = false
    AND EXISTS (SELECT 1 FROM "StudyItem" i
                WHERE i."sectionId" = s.id AND i.kind = 'NOTES' AND i."archivedAt" IS NULL)`;
const OLD_SECTIONS = `
  SELECT s.id FROM "BookSection" s
  WHERE s."isQuestionBank" = false AND s.id NOT IN (${STUDIO_SECTIONS})`;
const BANK_ITEMS = `
  SELECT i.id FROM "StudyItem" i JOIN "BookSection" s ON s.id = i."sectionId"
  WHERE s."isQuestionBank" = true`;

const one = async (client, sql) => Number((await client.query(sql)).rows[0].n);

export async function countWhatWouldGo(client) {
  const counts = {
    sections: await one(client, `SELECT count(*) n FROM (${OLD_SECTIONS}) x`),
    items: await one(
      client,
      `SELECT count(*) n FROM "StudyItem" WHERE "sectionId" IN (${OLD_SECTIONS}) OR id IN (${BANK_ITEMS})`,
    ),
    revisions: await one(
      client,
      `SELECT count(*) n FROM "ContentRevision" WHERE "itemId" IN
         (SELECT id FROM "StudyItem" WHERE "sectionId" IN (${OLD_SECTIONS}) OR id IN (${BANK_ITEMS}))`,
    ),
    studentNotes: await one(
      client,
      `SELECT count(*) n FROM "StudyNote" WHERE "sectionId" IN (${OLD_SECTIONS})`,
    ),
    bookmarks: await one(
      client,
      `SELECT count(*) n FROM "Bookmark" WHERE "sectionId" IN (${OLD_SECTIONS})`,
    ),
    progress: await one(
      client,
      `SELECT count(*) n FROM "SectionProgress" WHERE "sectionId" IN (${OLD_SECTIONS})`,
    ),
  };
  return counts;
}

export async function countKept(client) {
  return {
    studioSections: await one(client, `SELECT count(*) n FROM (${STUDIO_SECTIONS}) x`),
    books: await one(client, `SELECT count(*) n FROM "Book"`),
    subjects: await one(client, `SELECT count(*) n FROM "Course"`),
    users: await one(client, `SELECT count(*) n FROM "User"`),
  };
}

export async function deleteOldContent(client) {
  await client.query('BEGIN');
  try {
    await client.query(`DELETE FROM "BookSection" WHERE id IN (${OLD_SECTIONS})`);
    await client.query(`DELETE FROM "StudyItem" WHERE id IN (${BANK_ITEMS})`);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

/** Checks the backup file describes the database as it is now. Returns a problem text, or null. */
export async function backupProblem(client, file) {
  let doc;
  try {
    doc = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return `The backup file ${file} cannot be read. Make one with: pnpm db:export-content`;
  }
  if (doc.format !== 'ehp-export' || doc.scope !== 'full') {
    return 'That file is not a FULL export. Make one with: pnpm db:export-content (without --content-only).';
  }
  const age = Date.now() - Date.parse(doc.exportedAt);
  if (!(age >= 0 && age <= MAX_BACKUP_AGE_MS)) {
    return 'That backup is older than 2 hours. Make a new one with: pnpm db:export-content';
  }
  for (const table of ['BookSection', 'StudyItem', 'ContentRevision', 'StudyNote']) {
    const saved = doc.tables.find((entry) => entry.name === table)?.rowCount;
    const now = await one(client, `SELECT count(*) n FROM "${table}"`);
    if (saved !== now) {
      return `The backup does not match the database any more (${table}: backup ${saved}, now ${now}). Make a new backup.`;
    }
  }
  return null;
}

const show = (counts) => {
  console.log(`  old reading sections ........ ${counts.sections}`);
  console.log(`  study units (text, questions) ${counts.items}`);
  console.log(`  English/Bangla text versions . ${counts.revisions}`);
  console.log(`  students' saved notes ....... ${counts.studentNotes}`);
  console.log(`  students' bookmarks ......... ${counts.bookmarks}`);
  console.log(`  students' reading progress .. ${counts.progress}`);
};

async function main() {
  const { flags } = parseArgs(
    process.argv.slice(2).filter((a) => a !== '--'),
    ['--backup'],
  );
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const counts = await countWhatWouldGo(client);
    const kept = await countKept(client);
    console.log(
      flags['--apply']
        ? 'DELETING the old study material:'
        : 'DRY RUN. This WOULD permanently delete:',
    );
    show(counts);
    console.log(
      `Kept: ${kept.studioSections} Content Studio section(s), ${kept.books} book(s), ${kept.subjects} subject(s), ${kept.users} user(s).`,
    );
    if (!flags['--apply']) {
      console.log(
        '\nNothing was changed. To delete: make a backup with `pnpm db:export-content`, then run',
      );
      console.log('  pnpm db:delete-old-content -- --apply --backup <the file it printed>');
      return;
    }
    if (!flags['--backup']) {
      console.error(
        '\nStopped: --backup <file> is required. Make one with: pnpm db:export-content',
      );
      process.exitCode = 1;
      return;
    }
    const problem = await backupProblem(client, String(flags['--backup']));
    if (problem) {
      console.error(`\nStopped: ${problem}`);
      process.exitCode = 1;
      return;
    }
    console.log('\nThe backup matches the database.');
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const typed = (await rl.question(`Type ${PHRASE} to delete all of this for good: `)).trim();
    rl.close();
    if (typed !== PHRASE) {
      console.log('Not confirmed. Nothing was changed.');
      process.exitCode = 1;
      return;
    }
    await deleteOldContent(client);
    const after = await countKept(client);
    const left = await countWhatWouldGo(client);
    console.log(`\nDone. Left to delete: ${left.sections} sections, ${left.items} units.`);
    console.log(
      `Kept: ${after.studioSections} Content Studio section(s), ${after.books} book(s), ${after.subjects} subject(s), ${after.users} user(s).`,
    );
  } finally {
    await client.end();
  }
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error('Failed:', error.message);
    process.exit(1);
  });
}
