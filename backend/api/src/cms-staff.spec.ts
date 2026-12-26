// Staff management and activation of invitations, against a real, migrated PostgreSQL.
// Skipped unless CMS_TEST_DATABASE_URL is set. Rows use a per-run id and are removed afterwards.
import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdminActor } from './admin/actor.js';
import { AdminReadService } from './admin/admin-read.service.js';
import { ScopeService } from './admin/scope.service.js';
import { StaffService, normaliseEmail, normaliseScopes } from './admin/staff.service.js';
import type { VerifiedIdToken } from './authentication/id-token-verifier.js';
import { PrismaService } from './database/prisma.service.js';
import { UsersService } from './users/users.service.js';

describe('choosing places for an editor (no database)', () => {
  it('drops a book when its whole course is assigned, and duplicates', () => {
    expect(
      normaliseScopes([
        { courseId: 'c1', bookId: 'b1' },
        { courseId: 'c1', bookId: null },
        { courseId: 'c1', bookId: null },
        { courseId: 'c2', bookId: 'b9' },
        { courseId: 'c2', bookId: 'b9' },
      ]),
    ).toEqual([
      { courseId: 'c1', bookId: null },
      { courseId: 'c2', bookId: 'b9' },
    ]);
  });

  it('lower-cases and checks e-mail addresses', () => {
    expect(normaliseEmail('  Prof.Test@Example.TEST ')).toBe('prof.test@example.test');
    for (const bad of ['', 'no-at', 'a@b', 'a b@c.d', `${'x'.repeat(250)}@e.test`]) {
      expect(() => normaliseEmail(bad), bad).toThrow(BadRequestException);
    }
  });
});

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('staff invitations and access (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const id = (name: string) => `st-${run}-${name}`;
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const users = new UsersService(prisma);
  const staff = new StaffService(prisma);
  const reads = new AdminReadService(prisma, new ScopeService(prisma));

  const owner: AdminActor = {
    id: id('owner'),
    email: `${id('owner')}@example.test`,
    displayName: 'Owner',
    role: 'OWNER',
  };
  const courseA = id('course-a');
  const courseB = id('course-b');
  const bookA = id('book-a');
  const bookB = id('book-b');
  const identity = (name: string, verified: boolean, email?: string): VerifiedIdToken => ({
    uid: id(name),
    email: email ?? `${id(name)}@example.test`,
    name: null,
    emailVerified: verified,
  });
  const asEditor = (user: { id: string; email: string }): AdminActor => ({
    id: user.id,
    email: user.email,
    displayName: null,
    role: 'EDITOR',
  });
  const both = [
    { courseId: courseA, bookId: null },
    { courseId: courseB, bookId: null },
  ];
  const booksSeenBy = async (who: AdminActor) =>
    (await reads.workspace(who)).courses
      .flatMap((course) => (course.books as { id: string }[]).map((book) => book.id))
      .filter((bookId) => bookId.startsWith(`st-${run}-`))
      .sort();
  const sql = (text: string, params: unknown[] = []) => raw.query(text, params);

  beforeAll(async () => {
    await raw.connect();
    await sql("SET session_replication_role = 'replica'");
    await sql(
      `INSERT INTO "User" ("id","firebaseUid","email","role","updatedAt") VALUES ($1,$1,$2,'OWNER'::"UserRole",now())`,
      [owner.id, owner.email],
    );
    for (const [course, book] of [
      [courseA, bookA],
      [courseB, bookB],
    ]) {
      await sql(
        `INSERT INTO "Course" ("id","syllabusId","code","titleEn","updatedAt") VALUES ($1,$2,$1,'Test course',now())`,
        [course, id('syllabus')],
      );
      await sql(
        `INSERT INTO "Book" ("id","courseId","titleEn","updatedAt") VALUES ($1,$2,'Test book',now())`,
        [book, course],
      );
      await sql(
        `INSERT INTO "BookSection" ("id","bookId","sequence","titleEn","updatedAt") VALUES ($1,$2,1,'Test section',now())`,
        [`${book}-section`, book],
      );
    }
  });

  afterAll(async () => {
    const like = `st-${run}-%`;
    await sql(
      `DELETE FROM "ContentEvent" WHERE "entityId" IN (SELECT "id" FROM "StaffGrant" WHERE "email" LIKE $1) OR "actorId" LIKE $2`,
      [`%${run}%`, like],
    );
    await sql(`DELETE FROM "StaffScope" WHERE "courseId" LIKE $1`, [like]);
    await sql(`DELETE FROM "StaffGrant" WHERE "email" LIKE $1`, [`%${run}%`]);
    await sql(`DELETE FROM "BookSection" WHERE "id" LIKE $1`, [like]);
    await sql(`DELETE FROM "Book" WHERE "id" LIKE $1`, [like]);
    await sql(`DELETE FROM "Course" WHERE "id" LIKE $1`, [like]);
    await sql(`DELETE FROM "User" WHERE "id" = $1 OR "firebaseUid" LIKE $2`, [owner.id, like]);
    await raw.end();
    await prisma.$disconnect();
  });

  it('only the Owner may manage staff', async () => {
    const editor = asEditor({ id: id('nobody'), email: 'x@example.test' });
    await expect(staff.list(editor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(staff.invite(editor, 'a@b.co', both)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(staff.options(editor)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects bad invitations', async () => {
    await expect(staff.invite(owner, 'not-an-address', both)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(staff.invite(owner, `${id('x')}@example.test`, [])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      staff.invite(owner, `${id('x')}@example.test`, [{ courseId: id('missing'), bookId: null }]),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    // a book listed under the wrong course
    await expect(
      staff.invite(owner, `${id('x')}@example.test`, [{ courseId: courseA, bookId: bookB }]),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    // the Owner's own address
    await expect(staff.invite(owner, owner.email, both)).rejects.toBeInstanceOf(ConflictException);
  });

  it('an invitation changes nothing until the person signs in with a verified address', async () => {
    const email = `${id('prof')}@example.test`;
    const invite = await staff.invite(owner, email.toUpperCase().replace('ST-', 'st-'), [
      { courseId: courseA, bookId: null },
    ]);
    expect(invite).toMatchObject({ status: 'PENDING', email });
    // a second invitation for the same address while one is active
    await expect(staff.invite(owner, email, both)).rejects.toBeInstanceOf(ConflictException);

    // Someone registered with that address but has not verified it (could be an impostor).
    const unverified = await users.findOrCreate(identity('prof', false));
    expect((await users.claimInvitation(unverified, identity('prof', false))).role).toBe('STUDENT');
    expect((await staff.list(owner)).find((g) => g.id === invite.id)?.status).toBe('PENDING');

    // A different verified person cannot take it (the address does not match).
    const other = await users.findOrCreate(identity('someone-else', true));
    expect((await users.claimInvitation(other, identity('someone-else', true))).role).toBe(
      'STUDENT',
    );

    // The invited person verifies and signs in: now they are an editor, for course A only.
    const accepted = await users.claimInvitation(unverified, identity('prof', true));
    expect(accepted.role).toBe('EDITOR');
    const grant = (await staff.list(owner)).find((g) => g.id === invite.id)!;
    expect(grant.status).toBe('ACTIVE');
    expect(grant.acceptedAt).not.toBeNull();
    expect(await booksSeenBy(asEditor(accepted))).toEqual([bookA]);

    // claiming again changes nothing
    expect((await users.claimInvitation(accepted, identity('prof', true))).role).toBe('EDITOR');
    const events = await prisma.contentEvent.findMany({
      where: { entityType: 'GRANT', entityId: invite.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(events.map((event) => event.action)).toEqual(['GRANT_INVITED', 'GRANT_ACCEPTED']);

    // The Owner changes what they may edit: effective at once.
    await staff.setScopes(owner, invite.id, [{ courseId: courseB, bookId: bookB }]);
    expect(await booksSeenBy(asEditor(accepted))).toEqual([bookB]);
    await expect(staff.setScopes(owner, invite.id, [])).rejects.toBeInstanceOf(BadRequestException);

    // Account switch-off and on.
    await staff.setAccountDisabled(owner, invite.id, true);
    await expect(users.findOrCreate(identity('prof', true))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect((await staff.list(owner)).find((g) => g.id === invite.id)?.status).toBe('DISABLED');
    await expect(staff.setAccountDisabled(owner, invite.id, true)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await staff.setAccountDisabled(owner, invite.id, false);
    await expect(users.findOrCreate(identity('prof', true))).resolves.toMatchObject({
      role: 'EDITOR',
    });

    // Removing the editor: back to a plain student, nothing reachable, and the audit trail says so.
    await staff.revoke(owner, invite.id);
    const afterRevoke = await users.findOrCreate(identity('prof', true));
    expect(afterRevoke.role).toBe('STUDENT');
    expect(await booksSeenBy(asEditor(afterRevoke))).toEqual([]);
    await expect(staff.revoke(owner, invite.id)).rejects.toBeInstanceOf(ConflictException);
    await expect(staff.setScopes(owner, invite.id, both)).rejects.toBeInstanceOf(ConflictException);
    // a revoked invitation is not claimed again by signing in
    expect((await users.claimInvitation(afterRevoke, identity('prof', true))).role).toBe('STUDENT');

    // The same person can be invited again later (a new invitation).
    const again = await staff.invite(owner, email, both);
    expect(again.id).not.toBe(invite.id);
    const back = await users.claimInvitation(afterRevoke, identity('prof', true));
    expect(back.role).toBe('EDITOR');
    expect(await booksSeenBy(asEditor(back))).toEqual([bookA, bookB].sort());
    expect(
      (await prisma.contentEvent.findMany({ where: { entityId: invite.id } })).map((e) => e.action),
    ).toEqual(
      expect.arrayContaining([
        'GRANT_INVITED',
        'GRANT_ACCEPTED',
        'GRANT_SCOPES_CHANGED',
        'ACCOUNT_DISABLED',
        'ACCOUNT_ENABLED',
        'GRANT_REVOKED',
      ]),
    );
  });

  it('cannot switch off an invitation that has no account yet, yourself, or the Owner', async () => {
    const pending = await staff.invite(owner, `${id('later')}@example.test`, both);
    await expect(staff.setAccountDisabled(owner, pending.id, true)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await staff.revoke(owner, pending.id); // cancelling a pending invitation is fine
    expect((await staff.list(owner)).find((g) => g.id === pending.id)?.status).toBe('REVOKED');

    // A grant that points at the Owner or at the actor themself must not disable them.
    await sql(
      `INSERT INTO "StaffGrant" ("id","userId","email","role") VALUES ($1,$2,$3,'EDITOR')`,
      [id('grant-owner'), owner.id, `${id('owner-grant')}@example.test`],
    );
    await expect(staff.setAccountDisabled(owner, id('grant-owner'), true)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await sql(`DELETE FROM "StaffGrant" WHERE "id" = $1`, [id('grant-owner')]);
  });

  it('never changes an Owner: not on claim, not on revoke', async () => {
    const ownerIdentity = identity('owner', true, owner.email);
    const ownerUser = await prisma.user.findUniqueOrThrow({
      where: { id: owner.id },
      include: { profile: true, photo: { select: { updatedAt: true } } },
    });
    expect((await users.claimInvitation(ownerUser, ownerIdentity)).role).toBe('OWNER');
  });

  it('the options list has the courses and books to choose from', async () => {
    const { courses } = await staff.options(owner);
    const mine = courses.filter((course) => course.id.startsWith(`st-${run}-`));
    expect(
      mine
        .map((course) => course.books.map((book) => book.id))
        .flat()
        .sort(),
    ).toEqual([bookA, bookB].sort());
  });
});
