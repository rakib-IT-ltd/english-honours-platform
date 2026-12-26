import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { VerifiedIdToken } from '../authentication/id-token-verifier.js';
import { MAX_PHOTO_BYTES, sniffImageType } from '../study-images/image-rules.js';
import type { SaveProfileInput, UpdateMeInput } from './dto/parse.js';

const WITH_PROFILE = { profile: true, photo: { select: { updatedAt: true } } } as const;

/** Prisma error code for a foreign key violation. */
const FOREIGN_KEY_VIOLATION = 'P2003';
const UNIQUE_VIOLATION = 'P2002';

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns the user for a verified Firebase identity, creating the row on first sign-in. */
  async findOrCreate(identity: VerifiedIdToken) {
    if (!identity.email) {
      throw new UnauthorizedException('The account has no email address');
    }
    let user;
    try {
      user = await this.prisma.user.upsert({
        where: { firebaseUid: identity.uid },
        update: {},
        create: { firebaseUid: identity.uid, email: identity.email, displayName: identity.name },
        include: WITH_PROFILE,
      });
    } catch (error) {
      if (errorCode(error) === UNIQUE_VIOLATION) {
        throw new ConflictException('This email address is already linked to another account');
      }
      throw error;
    }
    // A disabled account is refused everywhere that identifies a user (students and staff alike).
    if (user.disabledAt) throw new ForbiddenException('This account has been disabled');
    return user;
  }

  /**
   * Turns a pending staff invitation into an editor account. Only when the sign-in provider says the
   * person controls the invited e-mail address: otherwise anyone could register with a professor's
   * address first and receive the access. Does nothing for anyone who is not a plain student.
   */
  async claimInvitation(user: UserWithProfile, identity: VerifiedIdToken) {
    if (user.role !== 'STUDENT' || !identity.emailVerified || !identity.email) return user;
    const email = identity.email.toLowerCase();
    if (user.email.toLowerCase() !== email) return user;
    const grant = await this.prisma.staffGrant.findFirst({
      where: { email, revokedAt: null, userId: null },
      select: { id: true },
    });
    if (!grant) return user;
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.staffGrant.updateMany({
        where: { id: grant.id, revokedAt: null, userId: null },
        data: { userId: user.id, acceptedAt: new Date() },
      });
      if (claimed.count !== 1) return; // revoked or claimed at the same moment
      await tx.user.update({ where: { id: user.id }, data: { role: 'EDITOR' } });
      await tx.contentEvent.create({
        data: {
          entityType: 'GRANT',
          entityId: grant.id,
          action: 'GRANT_ACCEPTED',
          actorId: user.id,
          comment: email,
        },
      });
    });
    return this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, include: WITH_PROFILE });
  }

  async updateAccount(userId: string, input: UpdateMeInput) {
    return this.prisma.user.update({
      where: { id: userId },
      data: input,
      include: WITH_PROFILE,
    });
  }

  /** Stores (or replaces) the student's own profile photo; only JPEG, PNG or WebP, kept small. */
  async savePhoto(userId: string, body: unknown) {
    if (!Buffer.isBuffer(body) || body.length === 0)
      throw new BadRequestException('Send the photo as the request body (JPEG, PNG or WebP).');
    if (body.length > MAX_PHOTO_BYTES)
      throw new PayloadTooLargeException('The photo is too large (limit 400 KB).');
    const mimeType = sniffImageType(body);
    if (!mimeType) throw new UnsupportedMediaTypeException('Only JPEG, PNG and WebP photos.');
    const data = new Uint8Array(body);
    await this.prisma.profilePhoto.upsert({
      where: { userId },
      update: { mimeType, byteSize: body.length, data },
      create: { userId, mimeType, byteSize: body.length, data },
    });
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: WITH_PROFILE });
  }

  async readPhoto(userId: string): Promise<{ mimeType: string; data: Buffer }> {
    const row = await this.prisma.profilePhoto.findUnique({
      where: { userId },
      select: { mimeType: true, data: true },
    });
    if (!row) throw new NotFoundException('No profile photo');
    return { mimeType: row.mimeType, data: Buffer.from(row.data) };
  }

  async removePhoto(userId: string) {
    await this.prisma.profilePhoto.deleteMany({ where: { userId } });
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: WITH_PROFILE });
  }

  /**
   * Saves the student's academic identity. The database also enforces these rules through
   * composite foreign keys; the checks here exist to return a clear message.
   */
  async saveProfile(userId: string, input: SaveProfileInput) {
    const program = await this.prisma.academicProgram.findUnique({
      where: { id: input.academicProgramId },
      select: { universityId: true, levels: { select: { levelId: true } } },
    });
    if (!program || program.universityId !== input.universityId) {
      throw new UnprocessableEntityException(
        'The academic program does not exist at the selected university',
      );
    }
    if (!program.levels.some((level) => level.levelId === input.academicLevelId)) {
      throw new UnprocessableEntityException('The selected program does not offer this level');
    }
    if (input.academicSessionId) {
      const session = await this.prisma.academicSession.findUnique({
        where: { id: input.academicSessionId },
        select: { universityId: true },
      });
      if (!session || session.universityId !== input.universityId) {
        throw new UnprocessableEntityException(
          'The academic session does not exist at the selected university',
        );
      }
    }

    const data = {
      universityId: input.universityId,
      academicProgramId: input.academicProgramId,
      academicLevelId: input.academicLevelId,
      academicSessionId: input.academicSessionId,
    };
    try {
      await this.prisma.studentProfile.upsert({
        where: { userId },
        update: data,
        create: { userId, ...data },
      });
    } catch (error) {
      if (errorCode(error) === FOREIGN_KEY_VIOLATION) {
        throw new UnprocessableEntityException('The selected academic identity is not valid');
      }
      throw error;
    }
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: WITH_PROFILE });
  }
}

export type UserWithProfile = Awaited<ReturnType<UsersService['findOrCreate']>>;

const OPTIONAL_DETAILS = [
  'photo',
  'phone',
  'rollNumber',
  'registrationNumber',
  'sessionLabel',
  'collegeName',
] as const;
type MeSource = Omit<UserWithProfile, (typeof OPTIONAL_DETAILS)[number]> &
  Partial<Pick<UserWithProfile, (typeof OPTIONAL_DETAILS)[number]>>;

/** Public shape of the current user (never exposes the Firebase uid). */
export function toMe(user: MeSource, emailVerified = false) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    preferredLanguage: user.preferredLanguage,
    contentLanguage: user.contentLanguage,
    phone: user.phone ?? null,
    rollNumber: user.rollNumber ?? null,
    registrationNumber: user.registrationNumber ?? null,
    sessionLabel: user.sessionLabel ?? null,
    collegeName: user.collegeName ?? null,
    hasPhoto: Boolean(user.photo),
    photoUpdatedAt: user.photo ? user.photo.updatedAt.toISOString() : null,
    /** Whether the sign-in provider has confirmed the e-mail address (needed to activate a staff invitation). */
    emailVerified,
    profile: user.profile
      ? {
          universityId: user.profile.universityId,
          academicProgramId: user.profile.academicProgramId,
          academicLevelId: user.profile.academicLevelId,
          academicSessionId: user.profile.academicSessionId,
        }
      : null,
  };
}
