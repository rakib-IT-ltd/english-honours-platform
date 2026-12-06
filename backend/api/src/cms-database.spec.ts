// Database rules of the academic CMS (migration 20261203100000_cms_revisions): the guarantees that
// must hold in the database itself, whatever the application code does. Needs a migrated PostgreSQL
// and is skipped unless CMS_TEST_DATABASE_URL is set (CI sets it in the "database" job).
//
// Every test runs inside a transaction that is rolled back, so nothing is left behind. Test fixtures
// are inserted with foreign keys switched off (superuser only), then the rules are checked with
// everything switched back on.
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('CMS database rules', () => {
  const client = new pg.Client({ connectionString: url });

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.query('ROLLBACK').catch(() => undefined);
    await client.end();
  });
  beforeEach(async () => {
    await client.query('ROLLBACK');
    await client.query('BEGIN');
    // Fixtures only: one study unit whose section does not need to exist.
    await client.query("SET LOCAL session_replication_role = 'replica'");
    await client.query(
      `INSERT INTO "StudyItem" ("id","sectionId","kind","sequence","textEn","noteBn","updatedAt")
       VALUES ('t-item','t-section','QUOTATION',1,'A quotation','Bangla meaning', now())`,
    );
    await client.query("SET LOCAL session_replication_role = 'origin'");
    // The migration may have copied real items into revisions; the tests care only about 't-item'.
  });

  async function revision(
    id: string,
    language: string,
    version: number,
    status: string,
    extra: { text?: string | null; note?: string | null; origin?: string } = {},
  ) {
    const text = extra.text === undefined ? 'text' : extra.text;
    await client.query('SAVEPOINT s');
    try {
      await client.query(
        `INSERT INTO "ContentRevision" ("id","itemId","language","versionNumber","text","note","status","origin","updatedAt")
         VALUES ($1,'t-item',$2,$3,$4,$5,$6::"RevisionStatus",$7::"RevisionOrigin", now())`,
        [id, language, version, text, extra.note ?? null, status, extra.origin ?? 'HUMAN'],
      );
      await client.query('RELEASE SAVEPOINT s');
      return 'ok';
    } catch (error) {
      await client.query('ROLLBACK TO SAVEPOINT s');
      return (error as { code?: string }).code ?? 'error';
    }
  }

  it('allows only one PUBLISHED revision per unit and language', async () => {
    expect(await revision('r1', 'en', 1, 'PUBLISHED')).toBe('ok');
    expect(await revision('r2', 'en', 2, 'PUBLISHED')).toBe('23505'); // unique violation
    expect(await revision('r3', 'bn', 1, 'PUBLISHED')).toBe('ok'); // other language is independent
  });

  it('allows only one working copy per unit and language, but one next to the published one', async () => {
    expect(await revision('r1', 'en', 1, 'PUBLISHED')).toBe('ok');
    expect(await revision('r2', 'en', 2, 'DRAFT')).toBe('ok');
    expect(await revision('r3', 'en', 3, 'SUBMITTED')).toBe('23505');
    expect(await revision('r4', 'en', 4, 'REJECTED')).toBe('23505');
    expect(await revision('r5', 'en', 5, 'APPROVED')).toBe('23505');
    expect(await revision('r6', 'bn', 1, 'DRAFT')).toBe('ok'); // Bangla draft does not block English
    // superseded / withdrawn history is unlimited
    expect(await revision('r7', 'en', 6, 'SUPERSEDED')).toBe('ok');
    expect(await revision('r8', 'en', 7, 'WITHDRAWN')).toBe('ok');
  });

  it('rejects an unknown language, version 0 and a revision with neither text nor note', async () => {
    expect(await revision('r1', 'fr', 1, 'DRAFT')).toBe('23514'); // check violation
    expect(await revision('r2', 'en', 0, 'DRAFT')).toBe('23514');
    expect(await revision('r3', 'en', 1, 'DRAFT', { text: null, note: null })).toBe('23514');
    expect(await revision('r4', 'bn', 1, 'DRAFT', { text: null, note: 'only a meaning' })).toBe(
      'ok',
    );
  });

  it('rejects a duplicate version number', async () => {
    expect(await revision('r1', 'en', 1, 'SUPERSEDED')).toBe('ok');
    expect(await revision('r2', 'en', 1, 'SUPERSEDED')).toBe('23505');
  });

  it('keeps the audit trail append-only', async () => {
    await client.query(
      `INSERT INTO "ContentEvent" ("id","entityType","entityId","action") VALUES ('e1','REVISION','r1','TEST')`,
    );
    await client.query('SAVEPOINT a');
    await expect(
      client.query(`UPDATE "ContentEvent" SET "action" = 'X' WHERE "id" = 'e1'`),
    ).rejects.toThrow(/append-only/);
    await client.query('ROLLBACK TO SAVEPOINT a');
    await expect(client.query(`DELETE FROM "ContentEvent" WHERE "id" = 'e1'`)).rejects.toThrow(
      /append-only/,
    );
  });

  it('refuses an unknown event entity type, an unknown content language and a non-editor grant role', async () => {
    const attempts = [
      `INSERT INTO "ContentEvent" ("id","entityType","entityId","action") VALUES ('e2','NOPE','x','T')`,
      `INSERT INTO "User" ("id","firebaseUid","email","contentLanguage","updatedAt") VALUES ('u-t','f-t','t@t.test','fr', now())`,
      `INSERT INTO "StaffGrant" ("id","email","role") VALUES ('g1','a@b.test','OWNER')`,
    ];
    await client.query('SAVEPOINT c');
    for (const sql of attempts) {
      await expect(client.query(sql)).rejects.toThrow(/check constraint/);
      await client.query('ROLLBACK TO SAVEPOINT c');
    }
  });

  it('allows one active grant per e-mail', async () => {
    await client.query(`INSERT INTO "StaffGrant" ("id","email") VALUES ('g1','prof@example.test')`);
    await client.query('SAVEPOINT g');
    await expect(
      client.query(`INSERT INTO "StaffGrant" ("id","email") VALUES ('g2','prof@example.test')`),
    ).rejects.toThrow(/unique/);
    await client.query('ROLLBACK TO SAVEPOINT g');
    await client.query(`UPDATE "StaffGrant" SET "revokedAt" = now() WHERE "id" = 'g1'`);
    await client.query(`INSERT INTO "StaffGrant" ("id","email") VALUES ('g2','prof@example.test')`);
  });

  describe('import sync (ehp_sync_import_revisions)', () => {
    async function rows() {
      const { rows: found } = await client.query(
        `SELECT "language","versionNumber","text","note","status","origin" FROM "ContentRevision"
         WHERE "itemId" = 't-item' ORDER BY "language","versionNumber"`,
      );
      return found as {
        language: string;
        versionNumber: number;
        text: string | null;
        note: string | null;
        status: string;
        origin: string;
      }[];
    }
    /** Changes the staging text the way a content file does (fixture row has no real section). */
    const changeStaging = async (textEn: string) => {
      await client.query("SET LOCAL session_replication_role = 'replica'");
      await client.query(`UPDATE "StudyItem" SET "textEn" = $1 WHERE "id" = 't-item'`, [textEn]);
      await client.query("SET LOCAL session_replication_role = 'origin'");
    };
    const sync = async () => {
      const { rows: out } = await client.query('SELECT "ehp_sync_import_revisions"() AS n');
      return (out[0] as { n: number }).n;
    };

    it('creates a DRAFT per language that has text or a note, once', async () => {
      const created = await sync();
      expect(created).toBeGreaterThanOrEqual(2);
      expect(await rows()).toEqual([
        {
          language: 'bn',
          versionNumber: 1,
          text: null,
          note: 'Bangla meaning',
          status: 'DRAFT',
          origin: 'IMPORT',
        },
        {
          language: 'en',
          versionNumber: 1,
          text: 'A quotation',
          note: null,
          status: 'DRAFT',
          origin: 'IMPORT',
        },
      ]);
      const before = (await rows()).length;
      await sync();
      expect((await rows()).length).toBe(before); // reloading an unchanged file creates nothing
    });

    it('refreshes an unpublished import draft in place when the file changes', async () => {
      await sync();
      await changeStaging('A corrected quotation');
      await sync();
      const en = (await rows()).filter((r) => r.language === 'en');
      expect(en).toEqual([
        {
          language: 'en',
          versionNumber: 1,
          text: 'A corrected quotation',
          note: null,
          status: 'DRAFT',
          origin: 'IMPORT',
        },
      ]);
    });

    it('never touches published text: a changed file arrives as a new DRAFT version', async () => {
      await sync();
      await client.query(
        `UPDATE "ContentRevision" SET "status" = 'PUBLISHED' WHERE "itemId" = 't-item'`,
      );
      await changeStaging('Changed in the file');
      await sync();
      const en = (await rows()).filter((r) => r.language === 'en');
      expect(en.map((r) => [r.versionNumber, r.status, r.text])).toEqual([
        [1, 'PUBLISHED', 'A quotation'],
        [2, 'DRAFT', 'Changed in the file'],
      ]);
    });

    it("does not overwrite someone's open working copy", async () => {
      await sync();
      await client.query(
        `UPDATE "ContentRevision" SET "status" = 'PUBLISHED' WHERE "itemId" = 't-item'`,
      );
      await revision('human', 'en', 2, 'SUBMITTED', {
        text: 'Written by a professor',
        origin: 'HUMAN',
      });
      await changeStaging('Changed in the file');
      await sync();
      const en = (await rows()).filter((r) => r.language === 'en');
      expect(en.map((r) => [r.versionNumber, r.status, r.text])).toEqual([
        [1, 'PUBLISHED', 'A quotation'],
        [2, 'SUBMITTED', 'Written by a professor'],
      ]);
    });
  });
});
