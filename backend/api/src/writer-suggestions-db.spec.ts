// Reader suggestions about writer profiles, against a real migrated PostgreSQL.
// Skipped unless CMS_TEST_DATABASE_URL is set. Clearly labelled TEST data, removed afterwards.
import { randomBytes } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdminActor } from './admin/actor.js';
import { PrismaService } from './database/prisma.service.js';
import { AdminWriterSuggestionsService } from './writers/admin-writer-suggestions.service.js';
import { parseWork, parseWriter } from './writers/writer-fields.js';
import { AdminWritersService } from './writers/admin-writers.service.js';
import { parseWriterSuggestion } from './writers/writer-suggestions.js';
import { WritersService } from './writers/writers.service.js';

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('writer suggestions (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const admin = new AdminWritersService(prisma);
  const reader = new WritersService(prisma);
  const inbox = new AdminWriterSuggestionsService(prisma);
  const sql = (text: string, params: unknown[] = []) => raw.query(text, params);

  const owner: AdminActor = {
    id: `ws-${run}-owner`,
    email: 'o@x.test',
    displayName: null,
    role: 'OWNER',
  };
  const editor: AdminActor = { ...owner, role: 'EDITOR' };
  const intro = { html: '<p>TEST body</p>', text: 'TEST body' };
  const writerIds: string[] = [];
  const slug = (name: string) => `test-${run}-${name}`;

  async function publishedWriter(name: string) {
    const made = await admin.create(
      owner,
      parseWriter(
        {
          name: `TEST ${name}`,
          slug: slug(name),
          nationality: 'TESTLAND',
          occupation: 'Test writer',
          intro: 'TEST intro.',
          periods: ['RENAISSANCE'],
          categories: ['POET'],
        },
        true,
      ),
    );
    writerIds.push(made.id);
    await admin.saveSection(owner, made.id, 'introduction', intro);
    await admin.publish(owner, made.id);
    return made.id;
  }

  const suggest = (writer: string, body: Record<string, unknown>) =>
    reader.suggest(
      slug(writer),
      parseWriterSuggestion({ message: 'TEST: please check this.', ...body }),
    );
  const count = async () =>
    Number(
      (
        await sql(`SELECT count(*) FROM "WriterSuggestion" WHERE "writerId" = ANY($1::text[])`, [
          writerIds,
        ])
      ).rows[0].count,
    );

  beforeAll(async () => {
    await raw.connect();
    await sql("SET session_replication_role = 'replica'");
    await sql(
      `INSERT INTO "User" ("id","firebaseUid","email","role","updatedAt") VALUES ($1,$1,$2,'OWNER'::"UserRole",now())`,
      [owner.id, owner.email],
    );
  });

  afterAll(async () => {
    await sql(`DELETE FROM "ContentEvent" WHERE "actorId" = $1`, [owner.id]);
    for (const id of writerIds) {
      await sql(`DELETE FROM "WriterSuggestion" WHERE "writerId" = $1`, [id]);
      await sql(`DELETE FROM "Writer" WHERE "id" = $1`, [id]);
    }
    await sql(`DELETE FROM "User" WHERE "id" = $1`, [owner.id]);
    await raw.end();
    await prisma.$disconnect();
  });

  it('stores a suggestion for a published writer as PENDING, and only then', async () => {
    const id = await publishedWriter('pub');
    await suggest('pub', { contact: 'reader@x.test', sectionKey: 'introduction' });
    const row = (await sql(`SELECT * FROM "WriterSuggestion" WHERE "writerId" = $1`, [id])).rows[0];
    expect(row.status).toBe('PENDING');
    expect(row.reviewedAt).toBeNull();
    expect(row.sectionKey).toBe('introduction');

    const draft = await admin.create(
      owner,
      parseWriter(
        { name: 'TEST draft', slug: slug('draft'), nationality: 'x', occupation: 'x', intro: 'x' },
        true,
      ),
    );
    writerIds.push(draft.id);
    await expect(suggest('draft', {})).rejects.toThrow(/not found/i);
    await expect(suggest('missing', {})).rejects.toThrow(/not found/i);
  });

  it('a robot (filled honeypot) is told it worked but nothing is stored', async () => {
    await publishedWriter('bot');
    const before = await count();
    await suggest('bot', { website: 'http://spam.test' });
    expect(await count()).toBe(before);
  });

  it('a work must be published and belong to the writer', async () => {
    const id = await publishedWriter('works');
    const other = await publishedWriter('other');
    const work = await admin.addWork(
      owner,
      id,
      parseWork({ title: 'TEST work', slug: slug('work'), genre: 'TRAGEDY' }, true),
    );
    await expect(suggest('works', { workSlug: slug('work') })).rejects.toThrow(/not part/i);
    await admin.saveWorkSection(owner, work.id, 'introduction', intro);
    await admin.setWorkStatus(owner, work.id, true);
    await suggest('works', { workSlug: slug('work') });
    await expect(
      reader.suggest(
        slug('other'),
        parseWriterSuggestion({ message: 'TEST: wrong writer', workSlug: slug('work') }),
      ),
    ).rejects.toThrow(/not part/i);
    expect(other).toBeTruthy();
  });

  it('only the Owner reads or decides; a decision sets reviewer fields and is audited', async () => {
    const id = await publishedWriter('decide');
    await suggest('decide', {});
    await expect(inbox.list(editor, { skip: 0, take: 25 })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const page = await inbox.list(owner, { status: 'PENDING', skip: 0, take: 100 });
    const mine = page.items.find((i) => i.writer.id === id)!;
    expect(mine.writer.slug).toBe(slug('decide'));
    expect(page.statusCounts.PENDING).toBeGreaterThan(0);
    await expect(
      inbox.decide(editor, mine.id, { status: 'ACCEPTED', reviewNote: undefined }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const done = await inbox.decide(owner, mine.id, {
      status: 'ACCEPTED',
      reviewNote: 'TEST note',
    });
    expect(done.status).toBe('ACCEPTED');
    expect(done.reviewedById).toBe(owner.id);
    expect(done.reviewedAt).not.toBeNull();
    const events = await sql(
      `SELECT "fromStatus","toStatus" FROM "ContentEvent" WHERE "entityId" = $1 AND "entityType" = 'SUGGESTION'`,
      [mine.id],
    );
    expect(events.rows).toEqual([{ fromStatus: 'PENDING', toStatus: 'ACCEPTED' }]);

    const back = await inbox.decide(owner, mine.id, { status: 'PENDING', reviewNote: undefined });
    expect(back.reviewedAt).toBeNull();
    expect(back.reviewedById).toBeNull();
  });
});
