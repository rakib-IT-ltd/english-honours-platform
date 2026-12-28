// Imports a writer profile DRAFT from a JSON file (see docs/writers/shakespeare.draft.json).
// Usage: pnpm db:import-writer -- docs/writers/shakespeare.draft.json --owner you@example.com
// Content workflow: Draft -> Academic Review -> Approval -> Publication. This script only ever
// creates DRAFTS: the writer and every work stay unpublished until the Owner reviews the text in the
// admin screens and presses Publish. It never changes or overwrites anything that exists: if the
// writer's web address is already taken it stops and changes nothing. The import is written to the
// audit trail as the given Owner. No pictures are imported (they need a recorded, checked licence;
// the Owner uploads them in the admin screens).
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { markupToHtml, markupToText } from './lib/writer-markup.mjs';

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
const owner = flag('--owner')?.trim().toLowerCase();
const file = args.find((a, i) => !a.startsWith('--') && !String(args[i - 1]).startsWith('--'));
if (!process.env.DATABASE_URL || !file || !owner?.includes('@')) {
  console.error(
    'Usage: pnpm db:import-writer -- <file.json> --owner you@example.com\n' +
      '(DATABASE_URL must be set. The Owner account must already exist.)',
  );
  process.exit(1);
}

const draft = JSON.parse(readFileSync(file, 'utf8'));
const w = draft.writer;
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('BEGIN');
  const { rows: users } = await client.query(
    `SELECT id, role, "disabledAt" FROM "User" WHERE lower(email) = $1`,
    [owner],
  );
  if (users.length === 0 || users[0].role !== 'OWNER' || users[0].disabledAt) {
    throw new Error(`${owner} is not an active Owner account.`);
  }
  const ownerId = users[0].id;
  const { rows: existing } = await client.query(`SELECT id FROM "Writer" WHERE slug = $1`, [
    w.slug,
  ]);
  if (existing.length > 0) {
    console.log(`A writer with the address "${w.slug}" already exists. Nothing changed.`);
    await client.query('ROLLBACK');
    process.exit(0);
  }

  const writerId = randomUUID();
  await client.query(
    `INSERT INTO "Writer" ("id","slug","name","fullName","sortName","birthYear","deathYear","birthLabel",
       "deathLabel","nationality","occupation","intro","periods","categories","featured","status",
       "createdById","updatedById","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::"LiteraryPeriod"[],$14::"WriterCategory"[],
       $15,'DRAFT',$16,$16,now())`,
    [
      writerId,
      w.slug,
      w.name,
      w.fullName,
      w.sortName,
      w.birthYear ?? null,
      w.deathYear ?? null,
      w.birthLabel ?? null,
      w.deathLabel ?? null,
      w.nationality,
      w.occupation,
      w.intro,
      w.periods ?? [],
      w.categories ?? [],
      w.featured === true,
      ownerId,
    ],
  );

  for (const [key, source] of Object.entries(draft.sections ?? {})) {
    await client.query(
      `INSERT INTO "WriterSection" ("id","writerId","key","html","text","updatedAt")
       VALUES ($1,$2,$3,$4,$5,now())`,
      [randomUUID(), writerId, key, markupToHtml(source), markupToText(source)],
    );
  }

  let sequence = 0;
  for (const work of draft.works ?? []) {
    const workId = randomUUID();
    await client.query(
      `INSERT INTO "WriterWork" ("id","writerId","slug","title","genre","publicationInfo","yearSort",
         "certainty","summary","sequence","status","updatedAt")
       VALUES ($1,$2,$3,$4,$5::"WorkGenre",$6,$7,$8::"DateCertainty",$9,$10,'DRAFT',now())`,
      [
        workId,
        writerId,
        work.slug,
        work.title,
        work.genre,
        work.publicationInfo ?? null,
        work.yearSort ?? null,
        work.certainty ?? 'ESTABLISHED',
        work.summary ?? null,
        sequence++,
      ],
    );
    if (work.introduction) {
      await client.query(
        `INSERT INTO "WriterWorkSection" ("id","workId","key","html","text","updatedAt")
         VALUES ($1,$2,'introduction',$3,$4,now())`,
        [randomUUID(), workId, markupToHtml(work.introduction), markupToText(work.introduction)],
      );
    }
  }

  sequence = 0;
  for (const event of draft.timeline ?? []) {
    await client.query(
      `INSERT INTO "WriterTimelineEvent" ("id","writerId","yearLabel","sortYear","text","certainty","sequence")
       VALUES ($1,$2,$3,$4,$5,$6::"DateCertainty",$7)`,
      [
        randomUUID(),
        writerId,
        event.yearLabel,
        event.sortYear,
        event.text,
        event.certainty,
        sequence++,
      ],
    );
  }
  sequence = 0;
  for (const reference of draft.references ?? []) {
    await client.query(
      `INSERT INTO "WriterReference" ("id","writerId","citation","url","sequence") VALUES ($1,$2,$3,$4,$5)`,
      [randomUUID(), writerId, reference.citation, reference.url ?? null, sequence++],
    );
  }
  sequence = 0;
  for (const q of draft.examQuestions ?? []) {
    // A question is only ever "verified" with a recorded source; imported ones are practice questions.
    await client.query(
      `INSERT INTO "WriterExamQuestion" ("id","writerId","type","question","answerNotes","sourceVerified","sourceNote","sequence")
       VALUES ($1,$2,$3::"ExamQuestionType",$4,$5,false,NULL,$6)`,
      [randomUUID(), writerId, q.type, q.question, q.answerNotes ?? null, sequence++],
    );
  }

  await client.query(
    `INSERT INTO "ContentEvent" ("id","entityType","entityId","action","actorId","comment")
     VALUES (gen_random_uuid()::text,'WRITER',$1,'WRITER_CREATED',$2,$3)`,
    [writerId, ownerId, `Imported draft "${w.name}" with db:import-writer`],
  );
  await client.query('COMMIT');
  console.log(
    `Imported "${w.name}" as a DRAFT: ${Object.keys(draft.sections ?? {}).length} sections, ` +
      `${(draft.works ?? []).length} works, ${(draft.timeline ?? []).length} timeline dates. ` +
      'Nothing is published. Review it in Admin > Writer profiles.',
  );
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('Failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
