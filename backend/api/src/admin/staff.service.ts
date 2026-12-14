import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';
import { assertOwner, type AdminActor } from './actor.js';

/** One place an editor may work: a whole course, or a single book of it. */
export interface ScopeInput {
  courseId: string;
  bookId: string | null;
}

export type StaffStatus = 'PENDING' | 'ACTIVE' | 'DISABLED' | 'REVOKED';

type Tx = Prisma.TransactionClient;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lower-cases and checks an e-mail address; the same normal form is used when invitations are claimed. */
export function normaliseEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new BadRequestException('That does not look like an e-mail address');
  }
  return email;
}

/**
 * Removes duplicates, and drops a single-book entry when its whole course is assigned anyway.
 * Pure, so it is tested on its own.
 */
export function normaliseScopes(scopes: readonly ScopeInput[]): ScopeInput[] {
  const wholeCourses = new Set(scopes.filter((s) => s.bookId === null).map((s) => s.courseId));
  const seen = new Set<string>();
  const result: ScopeInput[] = [];
  for (const scope of scopes) {
    if (scope.bookId !== null && wholeCourses.has(scope.courseId)) continue;
    const key = `${scope.courseId}/${scope.bookId ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(scope);
  }
  return result;
}

const MAX_SCOPES = 200;

/**
 * Managing the editorial team. Owner only. Giving someone a grant never changes their account by
 * itself: the person becomes an editor when they next sign in with the invited address AND the sign-in
 * provider has verified it (UsersService.claimInvitation). Revoking takes effect at once.
 */
@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  /** Courses with their books, for choosing what an editor may work on. */
  async options(actor: AdminActor) {
    assertOwner(actor, 'Staff management');
    const courses = await this.prisma.course.findMany({
      where: { books: { some: {} } },
      orderBy: [{ sequence: 'asc' }, { code: 'asc' }],
      select: {
        id: true,
        code: true,
        titleEn: true,
        books: {
          orderBy: [{ sequence: 'asc' }, { titleEn: 'asc' }],
          select: { id: true, titleEn: true },
        },
      },
    });
    return { courses };
  }

  async list(actor: AdminActor) {
    assertOwner(actor, 'Staff management');
    const grants = await this.prisma.staffGrant.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        user: { select: { id: true, displayName: true, disabledAt: true } },
        scopes: {
          select: {
            id: true,
            courseId: true,
            bookId: true,
            course: { select: { code: true, titleEn: true } },
            book: { select: { titleEn: true } },
          },
        },
      },
    });
    return grants.map((grant) => ({
      id: grant.id,
      email: grant.email,
      displayName: grant.user?.displayName ?? null,
      status: statusOf(grant),
      createdAt: grant.createdAt,
      acceptedAt: grant.acceptedAt,
      revokedAt: grant.revokedAt,
      scopes: grant.scopes.map((scope) => ({
        courseId: scope.courseId,
        courseCode: scope.course.code,
        courseTitle: scope.course.titleEn,
        bookId: scope.bookId,
        bookTitle: scope.book?.titleEn ?? null,
      })),
    }));
  }

  async invite(actor: AdminActor, emailInput: string, scopesInput: readonly ScopeInput[]) {
    assertOwner(actor, 'Inviting an editor');
    const email = normaliseEmail(emailInput);
    const scopes = await this.checkedScopes(scopesInput);

    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { role: true },
    });
    if (existing?.role === 'OWNER') {
      throw new ConflictException('That address belongs to the Owner');
    }

    return this.guarded(() =>
      this.prisma.$transaction(async (tx) => {
        const grant = await tx.staffGrant.create({
          data: {
            email,
            role: 'EDITOR',
            grantedById: actor.id,
            scopes: { create: scopes },
          },
        });
        await this.event(tx, grant.id, 'GRANT_INVITED', actor.id, email);
        return { id: grant.id, email, status: 'PENDING' as const };
      }),
    );
  }

  /** Replaces what an active editor (or pending invitee) may work on. */
  async setScopes(actor: AdminActor, grantId: string, scopesInput: readonly ScopeInput[]) {
    assertOwner(actor, 'Changing what an editor may edit');
    const scopes = await this.checkedScopes(scopesInput);
    return this.guarded(() =>
      this.prisma.$transaction(async (tx) => {
        const grant = await this.activeGrant(tx, grantId);
        await tx.staffScope.deleteMany({ where: { grantId: grant.id } });
        await tx.staffScope.createMany({
          data: scopes.map((scope) => ({ ...scope, grantId: grant.id })),
        });
        await this.event(
          tx,
          grant.id,
          'GRANT_SCOPES_CHANGED',
          actor.id,
          `${scopes.length} place(s)`,
        );
        return { id: grant.id, scopes: scopes.length };
      }),
    );
  }

  /** Ends the invitation or the editor's access at once; the account itself stays (as a student). */
  async revoke(actor: AdminActor, grantId: string) {
    assertOwner(actor, 'Removing an editor');
    return this.guarded(() =>
      this.prisma.$transaction(async (tx) => {
        const grant = await this.activeGrant(tx, grantId);
        const done = await tx.staffGrant.updateMany({
          where: { id: grant.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        if (done.count !== 1) throw new ConflictException('This was already removed');
        if (grant.userId) {
          const others = await tx.staffGrant.count({
            where: { userId: grant.userId, revokedAt: null, id: { not: grant.id } },
          });
          // Never touches an Owner, and keeps editing rights if the person has another active grant.
          if (others === 0) {
            await tx.user.updateMany({
              where: { id: grant.userId, role: 'EDITOR' },
              data: { role: 'STUDENT' },
            });
          }
        }
        await this.event(tx, grant.id, 'GRANT_REVOKED', actor.id, grant.email);
        return { id: grant.id, status: 'REVOKED' as const };
      }),
    );
  }

  /** Switches the person's whole account off (or on again), e.g. after a lost password or an exit. */
  async setAccountDisabled(actor: AdminActor, grantId: string, disabled: boolean) {
    assertOwner(actor, 'Disabling an account');
    return this.guarded(() =>
      this.prisma.$transaction(async (tx) => {
        const grant = await tx.staffGrant.findUnique({
          where: { id: grantId },
          select: { id: true, userId: true, email: true },
        });
        if (!grant) throw new NotFoundException('Not found');
        if (!grant.userId) {
          throw new ConflictException('This person has not signed in yet, so there is no account');
        }
        if (grant.userId === actor.id) throw new ConflictException('You cannot disable yourself');
        const user = await tx.user.findUniqueOrThrow({
          where: { id: grant.userId },
          select: { id: true, role: true, disabledAt: true },
        });
        if (user.role === 'OWNER')
          throw new ConflictException('The Owner account cannot be disabled');
        if ((user.disabledAt !== null) === disabled) {
          throw new ConflictException(disabled ? 'Already disabled' : 'Not disabled');
        }
        await tx.user.update({
          where: { id: user.id },
          data: { disabledAt: disabled ? new Date() : null },
        });
        await this.event(
          tx,
          grant.id,
          disabled ? 'ACCOUNT_DISABLED' : 'ACCOUNT_ENABLED',
          actor.id,
          grant.email,
        );
        return { id: grant.id, accountDisabled: disabled };
      }),
    );
  }

  // ---------- helpers ----------

  private async activeGrant(tx: Tx, grantId: string) {
    const grant = await tx.staffGrant.findUnique({
      where: { id: grantId },
      select: { id: true, userId: true, email: true, revokedAt: true },
    });
    if (!grant) throw new NotFoundException('Not found');
    if (grant.revokedAt) throw new ConflictException('This was already removed');
    return grant;
  }

  /** Every place must exist, and a book must belong to the course it is listed under. */
  private async checkedScopes(input: readonly ScopeInput[]): Promise<ScopeInput[]> {
    const scopes = normaliseScopes(input);
    if (scopes.length === 0) throw new BadRequestException('Choose at least one course or book');
    if (scopes.length > MAX_SCOPES) throw new BadRequestException('Too many places chosen');
    const courses = await this.prisma.course.findMany({
      where: { id: { in: [...new Set(scopes.map((s) => s.courseId))] } },
      select: { id: true, books: { select: { id: true } } },
    });
    const booksOf = new Map(
      courses.map((course) => [course.id, new Set(course.books.map((b) => b.id))]),
    );
    for (const scope of scopes) {
      const books = booksOf.get(scope.courseId);
      if (!books) throw new UnprocessableEntityException('A chosen course does not exist');
      if (scope.bookId !== null && !books.has(scope.bookId)) {
        throw new UnprocessableEntityException('A chosen book is not part of its course');
      }
    }
    return scopes;
  }

  private async event(tx: Tx, grantId: string, action: string, actorId: string, comment: string) {
    await tx.contentEvent.create({
      data: { entityType: 'GRANT', entityId: grantId, action, actorId, comment },
    });
  }

  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error) {
        if ((error as { code: unknown }).code === 'P2002') {
          throw new ConflictException('This address already has an active invitation or access');
        }
      }
      throw error;
    }
  }
}

function statusOf(grant: {
  revokedAt: Date | null;
  userId: string | null;
  user: { disabledAt: Date | null } | null;
}): StaffStatus {
  if (grant.revokedAt) return 'REVOKED';
  if (grant.user?.disabledAt) return 'DISABLED';
  return grant.userId ? 'ACTIVE' : 'PENDING';
}
