// Publishes the DRAFT study sections of one book after an academic reviewer has approved them.
// Usage: pnpm db:publish-study -- "<book title>" --reviewed-by "<reviewer name>" [--course 311111]
// Content workflow: Draft -> Academic Review -> Approval -> Publication. Nothing is published
// unless a reviewer's name is given. The name is stored with every revision it publishes, and each
// publication is written to the audit trail (ContentEvent).
//
// What it publishes: the book's DRAFT sections, and the DRAFT revisions that were IMPORTED from the
// content files (origin IMPORT) in the book's sections, each replacing the version students saw
// before. Drafts written by a person in the CMS (origin HUMAN) are never published by this script;
// they go through the owner's approval.
import pg from 'pg';

try {
  process.loadEnvFile();
} catch {
  // no .env file - rely on the process environment
}
const args = process.argv.slice(2).filter((a) => a !== '--');
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : (args[i + 1] ?? null);
};
const reviewer = flag('--reviewed-by');
const course = flag('--course');
const title = args.find((a, i) => !a.startsWith('--') && !String(args[i - 1]).startsWith('--'));
if (!process.env.DATABASE_URL || !title || !reviewer?.trim()) {
  console.error(
    'Usage: pnpm db:publish-study -- "<book title>" --reviewed-by "<reviewer name>" [--course 311111]\n' +
      '(DATABASE_URL must be set. A reviewer name is required: nothing is published unreviewed.)',
  );
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('BEGIN');
  const { rows: books } = await client.query(
    `SELECT b.id, b."titleEn", c.code FROM "Book" b JOIN "Course" c ON c.id = b."courseId"
     WHERE b."titleEn" IN ($1, $2) AND ($3::text IS NULL OR c.code = $3)`,
    [title, `'${title}'`, course],
  );
  if (books.length !== 1) {
    throw new Error(
      `Expected exactly one book matching "${title}", found ${books.length}. Use --course to narrow it.`,
    );
  }
  const bookId = books[0].id;
  const name = reviewer.trim();

  // 1. The sections (as before).
  const sections = await client.query(
    `UPDATE "BookSection" SET "publicationStatus" = 'PUBLISHED', "updatedAt" = now()
     WHERE "bookId" = $1 AND "publicationStatus" <> 'PUBLISHED' RETURNING id`,
    [bookId],
  );
  const changedSections = new Set(sections.rows.map((row) => row.id));

  // 2. The imported draft revisions of the book's sections: the previous published version of the
  //    same unit and language is superseded, then the draft is published.
  const drafts = await client.query(
    `SELECT r.id, r."itemId", r."language", s.id AS "sectionId" FROM "ContentRevision" r
     JOIN "StudyItem" i ON i.id = r."itemId" JOIN "BookSection" s ON s.id = i."sectionId"
     WHERE s."bookId" = $1 AND r."status" = 'DRAFT' AND r."origin" = 'IMPORT' AND i."archivedAt" IS NULL
     ORDER BY r.id`,
    [bookId],
  );
  for (const draft of drafts.rows) {
    changedSections.add(draft.sectionId);
    const previous = await client.query(
      `UPDATE "ContentRevision" SET "status" = 'SUPERSEDED', "updatedAt" = now()
       WHERE "itemId" = $1 AND "language" = $2 AND "status" = 'PUBLISHED' RETURNING id`,
      [draft.itemId, draft.language],
    );
    for (const old of previous.rows) {
      await client.query(
        `INSERT INTO "ContentEvent" ("id","entityType","entityId","action","fromStatus","toStatus","comment")
         VALUES (gen_random_uuid()::text,'REVISION',$1,'SUPERSEDED','PUBLISHED','SUPERSEDED',$2)`,
        [old.id, `Replaced by a newly published version (db:publish-study, reviewed by ${name})`],
      );
    }
    await client.query(
      `UPDATE "ContentRevision" SET "status" = 'PUBLISHED', "publishedAt" = now(), "reviewedAt" = now(),
         "reviewerName" = $2, "updatedAt" = now() WHERE "id" = $1`,
      [draft.id, name],
    );
    await client.query(
      `INSERT INTO "ContentEvent" ("id","entityType","entityId","action","fromStatus","toStatus","comment")
       VALUES (gen_random_uuid()::text,'REVISION',$1,'PUBLISHED','DRAFT','PUBLISHED',$2)`,
      [draft.id, `Published by db:publish-study; reviewed by ${name}`],
    );
  }
  // Students' devices notice a change through this timestamp.
  await client.query(`UPDATE "BookSection" SET "contentUpdatedAt" = now() WHERE "id" = ANY($1)`, [
    [...changedSections],
  ]);
  await client.query('COMMIT');
  console.log(
    `Published ${sections.rowCount} section(s) and ${drafts.rowCount} text revision(s) of ${books[0].titleEn} (${books[0].code}); reviewed by ${name} on ${new Date().toISOString().slice(0, 10)}.`,
  );
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('Publish failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
