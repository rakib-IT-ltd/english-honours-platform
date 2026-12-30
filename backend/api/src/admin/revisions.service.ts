import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { richContent } from '../common/rich-text.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { isStudyKind, type StudyKind } from '../study/study-kinds.js';
import { actorLabel, assertOwner, type AdminActor } from './actor.js';
import {
  APPROVE_AND_PUBLISH_FROM,
  MAX_COMMENT_LENGTH,
  OPEN_STATUSES,
  TRANSITIONS,
  canRestore,
  checkContent,
  fieldRule,
  type Language,
  type RevisionStatus,
  type TransitionAction,
} from './revision-rules.js';
import { ScopeService, type ItemContext } from './scope.service.js';

type Tx = Prisma.TransactionClient;

export interface DraftInput {
  text?: string | null;
  /** Formatted text from the rich editor. Sent instead of `text`; the plain text is derived here. */
  html?: string | null;
  note?: string | null;
  example?: string | null;
  /** The `updatedAt` of the draft the editor started from; required when a draft already exists. */
  expectedUpdatedAt?: string | null;
}

export interface NewUnitInput {
  kind: StudyKind;
  language: Language;
  text?: string | null;
  html?: string | null;
  note?: string | null;
  example?: string | null;
  /** Only for a question: brief, short or broad. */
  questionType?: 'BRIEF' | 'SHORT' | 'BROAD' | null;
}

const UNIQUE_VIOLATION = 'P2002';
const MAX_HTML_LENGTH = 400_000;

/**
 * Turns what an editor sent into plain `text` plus cleaned `html`. Formatted content (`html`) is
 * cleaned on the server and its plain text derived; a request may not send both forms, so they can
 * never disagree. Plain `text` alone is saved as before, with no html.
 */
function resolveRich(input: {
  text?: string | null;
  html?: string | null;
  note?: string | null;
  example?: string | null;
}): {
  input: { text?: string | null; note?: string | null; example?: string | null };
  html: string | null;
} {
  if (input.html === undefined || input.html === null) {
    return { input: { text: input.text, note: input.note, example: input.example }, html: null };
  }
  if (input.text !== undefined && input.text !== null) {
    throw new BadRequestException('Send either text or html, not both');
  }
  if (input.html.length > MAX_HTML_LENGTH) {
    throw new UnprocessableEntityException(`html must be at most ${MAX_HTML_LENGTH} characters`);
  }
  const rich = richContent(input.html);
  return { input: { text: rich.text, note: input.note, example: input.example }, html: rich.html };
}

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined;
}

function plain(status: RevisionStatus): string {
  return status.toLowerCase().replace('_', ' ');
}

function cleanComment(comment: string | null | undefined): string | null {
  const trimmed = comment?.trim() ?? '';
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw new BadRequestException(`comment must be at most ${MAX_COMMENT_LENGTH} characters`);
  }
  return trimmed === '' ? null : trimmed;
}

/**
 * Every change to a revision's status goes through here, inside one database transaction together
 * with its audit-trail entry. The caller can only ask for an action; the status it leads to is
 * decided by TRANSITIONS, and every status change is a conditional update ("only if it is still in
 * the status I read"), so two people acting at once cannot both win.
 */
@Injectable()
export class RevisionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  // ---------- helpers ----------

  private async event(
    tx: Tx,
    entry: {
      entityType?: 'REVISION' | 'SECTION';
      entityId: string;
      action: string;
      from?: string | null;
      to?: string | null;
      actorId: string;
      comment?: string | null;
    },
  ): Promise<void> {
    await tx.contentEvent.create({
      data: {
        entityType: entry.entityType ?? 'REVISION',
        entityId: entry.entityId,
        action: entry.action,
        fromStatus: entry.from ?? null,
        toStatus: entry.to ?? null,
        actorId: entry.actorId,
        comment: entry.comment ?? null,
      },
    });
  }

  private async loadRevision(actor: AdminActor, revisionId: string) {
    const revision = await this.prisma.contentRevision.findUnique({ where: { id: revisionId } });
    if (!revision) throw new NotFoundException('Version not found');
    // 404 when the actor may not reach the unit: out of scope looks the same as missing.
    const context = await this.scope.requireItem(actor, revision.itemId);
    return { revision, context };
  }

  /** An editor changes only working copies they wrote or last edited; the Owner may change any. */
  private assertOwnsWorkingCopy(
    actor: AdminActor,
    revision: { authorId: string | null; lastEditedById: string | null },
  ): void {
    if (actor.role === 'OWNER') return;
    if (revision.authorId === actor.id || revision.lastEditedById === actor.id) return;
    throw new ForbiddenException('Only the editor who wrote this draft can do this');
  }

  /** Moves a revision only if it is still in one of the statuses it was read in. */
  private async move(
    tx: Tx,
    revisionId: string,
    from: readonly RevisionStatus[],
    data: Prisma.ContentRevisionUncheckedUpdateManyInput,
  ): Promise<void> {
    const result = await tx.contentRevision.updateMany({
      where: { id: revisionId, status: { in: [...from] } },
      data,
    });
    if (result.count !== 1) {
      throw new ConflictException(
        'This version was changed by someone else. Reload and try again.',
      );
    }
  }

  /** Marks the unit and its section as changed, which is what tells student devices to refresh. */
  private async touch(tx: Tx, context: ItemContext): Promise<void> {
    const now = new Date();
    await tx.studyItem.update({ where: { id: context.itemId }, data: { contentUpdatedAt: now } });
    await tx.bookSection.update({
      where: { id: context.sectionId },
      data: { contentUpdatedAt: now },
    });
  }

  private async nextVersion(tx: Tx, itemId: string, language: Language) {
    const last = await tx.contentRevision.findFirst({
      where: { itemId, language },
      orderBy: { versionNumber: 'desc' },
      select: { id: true, versionNumber: true },
    });
    return { number: (last?.versionNumber ?? 0) + 1, lastId: last?.id ?? null };
  }

  /** Publishes an APPROVED revision: the live one (if any) becomes SUPERSEDED, then this goes live. */
  private async publishApproved(
    tx: Tx,
    actor: AdminActor,
    revision: { id: string; itemId: string; language: string; versionNumber: number },
    context: ItemContext,
    comment: string | null,
  ): Promise<void> {
    const previous = await tx.contentRevision.findFirst({
      where: { itemId: revision.itemId, language: revision.language, status: 'PUBLISHED' },
      select: { id: true },
    });
    if (previous) {
      await this.move(tx, previous.id, ['PUBLISHED'], { status: 'SUPERSEDED' });
      await this.event(tx, {
        entityId: previous.id,
        action: 'SUPERSEDED',
        from: 'PUBLISHED',
        to: 'SUPERSEDED',
        actorId: actor.id,
        comment: `Replaced by version ${revision.versionNumber}`,
      });
    }
    await this.move(tx, revision.id, ['APPROVED'], {
      status: 'PUBLISHED',
      publishedAt: new Date(),
    });
    await this.touch(tx, context);
    await this.event(tx, {
      entityId: revision.id,
      action: 'PUBLISHED',
      from: 'APPROVED',
      to: 'PUBLISHED',
      actorId: actor.id,
      comment,
    });
  }

  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      // The partial unique indexes are the last line of defence against two people racing.
      if (errorCode(error) === UNIQUE_VIOLATION) {
        throw new ConflictException('Someone else changed this unit at the same moment. Reload.');
      }
      throw error;
    }
  }

  // ---------- editing ----------

  /**
   * Saves the working copy of one language of a unit: creates a DRAFT when there is none, otherwise
   * updates the existing DRAFT. Editing is refused once a version is submitted (until it is
   * reopened) and refused when the editor's copy is out of date (409), so nobody overwrites anybody.
   */
  async saveDraft(actor: AdminActor, itemId: string, language: Language, input: DraftInput) {
    const context = await this.scope.requireItem(actor, itemId);
    if (context.archivedAt) throw new ConflictException('This unit is archived');
    const rule = fieldRule(context.kind, language);
    if (!rule) {
      throw new UnprocessableEntityException(`${context.kind} has no ${language} version`);
    }
    const resolved = resolveRich(input);
    const html = resolved.html;
    const { content, problems } = checkContent(rule, resolved.input, false);
    if (problems.length > 0) throw new UnprocessableEntityException(problems.join('; '));

    return this.guarded(() =>
      this.prisma.$transaction(async (tx) => {
        const open = await tx.contentRevision.findFirst({
          where: { itemId, language, status: { in: [...OPEN_STATUSES] } },
        });

        if (open) {
          if (open.status === 'REJECTED') {
            throw new ConflictException('This version was rejected. Reopen it before editing.');
          }
          if (open.status !== 'DRAFT') {
            throw new ConflictException(
              `This version is ${plain(open.status)} and cannot be edited`,
            );
          }
          if (!input.expectedUpdatedAt) {
            throw new BadRequestException(
              'expectedUpdatedAt is required when a draft already exists',
            );
          }
          const expected = new Date(input.expectedUpdatedAt);
          if (Number.isNaN(expected.getTime())) {
            throw new BadRequestException('expectedUpdatedAt must be a date');
          }
          if (expected.getTime() !== open.updatedAt.getTime()) {
            throw new ConflictException(
              'Someone else has changed this draft since you opened it. Reload to see their changes.',
            );
          }
          const result = await tx.contentRevision.updateMany({
            where: { id: open.id, status: 'DRAFT', updatedAt: open.updatedAt },
            data: {
              text: content.text,
              html,
              note: content.note,
              example: content.example,
              lastEditedById: actor.id,
            },
          });
          if (result.count !== 1) {
            throw new ConflictException(
              'Someone else changed this draft at the same moment. Reload.',
            );
          }
          return tx.contentRevision.findUniqueOrThrow({ where: { id: open.id } });
        }

        if (input.expectedUpdatedAt) {
          throw new ConflictException(
            'That draft no longer exists (it was submitted or discarded).',
          );
        }
        const version = await this.nextVersion(tx, itemId, language);
        const published = await tx.contentRevision.findFirst({
          where: { itemId, language, status: 'PUBLISHED' },
          select: { id: true },
        });
        const created = await tx.contentRevision.create({
          data: {
            itemId,
            language,
            versionNumber: version.number,
            text: content.text,
            html,
            note: content.note,
            example: content.example,
            status: 'DRAFT',
            origin: 'HUMAN',
            authorId: actor.id,
            lastEditedById: actor.id,
            basedOnRevisionId: published?.id ?? version.lastId,
          },
        });
        await this.event(tx, {
          entityId: created.id,
          action: 'CREATED',
          to: 'DRAFT',
          actorId: actor.id,
        });
        return created;
      }),
    );
  }

  /** Adds a new unit to a section, with its first draft. It stays hidden until published. */
  async createUnit(actor: AdminActor, sectionId: string, input: NewUnitInput) {
    const place = await this.scope.requireSection(actor, sectionId);
    if (!isStudyKind(input.kind)) throw new UnprocessableEntityException('Unknown kind');
    const rule = fieldRule(input.kind, input.language);
    if (!rule) {
      throw new UnprocessableEntityException(`${input.kind} has no ${input.language} version`);
    }
    if (input.questionType && input.kind !== 'QUESTION_ANSWER') {
      throw new UnprocessableEntityException('Only a question has a question type');
    }
    const resolved = resolveRich(input);
    const html = resolved.html;
    const { content, problems } = checkContent(rule, resolved.input, false);
    if (problems.length > 0) throw new UnprocessableEntityException(problems.join('; '));

    return this.guarded(() =>
      this.prisma.$transaction(async (tx) => {
        const last = await tx.studyItem.findFirst({
          where: { sectionId: place.sectionId, kind: input.kind },
          orderBy: { sequence: 'desc' },
          select: { sequence: true },
        });
        const item = await tx.studyItem.create({
          data: {
            sectionId: place.sectionId,
            kind: input.kind,
            sequence: (last?.sequence ?? 0) + 1,
            ...(input.questionType ? { questionType: input.questionType } : {}),
          },
        });
        const revision = await tx.contentRevision.create({
          data: {
            itemId: item.id,
            language: input.language,
            versionNumber: 1,
            text: content.text,
            html,
            note: content.note,
            example: content.example,
            status: 'DRAFT',
            origin: 'HUMAN',
            authorId: actor.id,
            lastEditedById: actor.id,
          },
        });
        await this.event(tx, {
          entityId: revision.id,
          action: 'CREATED',
          to: 'DRAFT',
          actorId: actor.id,
          comment: 'New unit',
        });
        return { itemId: item.id, sequence: item.sequence, revision };
      }),
    );
  }

  // ---------- the workflow ----------

  /** One status change: submit, reopen, discard (editors and Owner); open, approve, reject, publish, withdraw (Owner). */
  async transition(
    actor: AdminActor,
    revisionId: string,
    action: TransitionAction,
    commentInput?: string | null,
  ) {
    const rule = TRANSITIONS[action];
    if (rule.ownerOnly) assertOwner(actor, `To ${action} a version`);
    const comment = cleanComment(commentInput);
    const { revision, context } = await this.loadRevision(actor, revisionId);
    if (!rule.from.includes(revision.status)) {
      throw new ConflictException(`Cannot ${action} a version that is ${plain(revision.status)}`);
    }
    if (!rule.ownerOnly) this.assertOwnsWorkingCopy(actor, revision);
    if (action === 'reject' && !comment) {
      throw new BadRequestException('A reason is required when rejecting');
    }
    if (action === 'submit') {
      const kindRule = fieldRule(context.kind, revision.language as Language);
      const { problems } = checkContent(
        kindRule ?? { text: 'forbidden', note: 'forbidden' },
        revision,
        true,
      );
      if (!kindRule || problems.length > 0) {
        throw new UnprocessableEntityException(
          (kindRule ? problems : ['This unit has no version in this language']).join('; '),
        );
      }
    }

    return this.guarded(() =>
      this.prisma.$transaction(async (tx) => {
        const reviewing = {
          reviewedById: actor.id,
          reviewedAt: new Date(),
          reviewerName: actorLabel(actor),
        };
        if (action === 'publish') {
          await this.publishApproved(tx, actor, revision, context, comment);
        } else {
          const data: Prisma.ContentRevisionUncheckedUpdateManyInput = { status: rule.to };
          if (action === 'submit') data.submittedAt = new Date();
          if (action === 'approve')
            Object.assign(data, reviewing, comment ? { reviewComment: comment } : {});
          if (action === 'reject') Object.assign(data, reviewing, { reviewComment: comment });
          await this.move(tx, revision.id, rule.from, data);
          if (action === 'withdraw') await this.touch(tx, context);
          await this.event(tx, {
            entityId: revision.id,
            action: rule.event,
            from: revision.status,
            to: rule.to,
            actorId: actor.id,
            comment,
          });
        }
        return tx.contentRevision.findUniqueOrThrow({ where: { id: revision.id } });
      }),
    );
  }

  /** The Owner's default button: approve and publish in one step (both are recorded). */
  async approveAndPublish(actor: AdminActor, revisionId: string, commentInput?: string | null) {
    assertOwner(actor, 'To approve and publish a version');
    const comment = cleanComment(commentInput);
    const { revision, context } = await this.loadRevision(actor, revisionId);
    if (!APPROVE_AND_PUBLISH_FROM.includes(revision.status)) {
      throw new ConflictException(
        `Cannot approve and publish a version that is ${plain(revision.status)}`,
      );
    }
    return this.guarded(() =>
      this.prisma.$transaction(async (tx) => {
        await this.move(tx, revision.id, APPROVE_AND_PUBLISH_FROM, {
          status: 'APPROVED',
          reviewedById: actor.id,
          reviewedAt: new Date(),
          reviewerName: actorLabel(actor),
          ...(comment ? { reviewComment: comment } : {}),
        });
        await this.event(tx, {
          entityId: revision.id,
          action: 'APPROVED',
          from: revision.status,
          to: 'APPROVED',
          actorId: actor.id,
          comment,
        });
        await this.publishApproved(tx, actor, revision, context, comment);
        return tx.contentRevision.findUniqueOrThrow({ where: { id: revision.id } });
      }),
    );
  }

  /**
   * Brings an earlier live version back. History is never rewritten: the old text is copied into a
   * new version, which is published at once (the one live now becomes SUPERSEDED).
   */
  async restore(actor: AdminActor, revisionId: string, commentInput?: string | null) {
    assertOwner(actor, 'To restore a version');
    const comment = cleanComment(commentInput);
    const { revision, context } = await this.loadRevision(actor, revisionId);
    if (!canRestore(revision)) {
      throw new ConflictException(
        'Only a version that was live once and is not live now can be restored',
      );
    }
    return this.guarded(() =>
      this.prisma.$transaction(async (tx) => {
        const openCopy = await tx.contentRevision.findFirst({
          where: {
            itemId: revision.itemId,
            language: revision.language,
            status: { in: [...OPEN_STATUSES] },
          },
          select: { id: true },
        });
        if (openCopy) {
          throw new ConflictException('Finish or discard the working copy of this unit first');
        }
        const version = await this.nextVersion(tx, revision.itemId, revision.language as Language);
        const created = await tx.contentRevision.create({
          data: {
            itemId: revision.itemId,
            language: revision.language,
            versionNumber: version.number,
            text: revision.text,
            html: revision.html,
            note: revision.note,
            example: revision.example,
            status: 'APPROVED',
            origin: 'HUMAN',
            authorId: actor.id,
            lastEditedById: actor.id,
            reviewedById: actor.id,
            reviewedAt: new Date(),
            reviewerName: actorLabel(actor),
            reviewComment: `Restored from version ${revision.versionNumber}`,
            basedOnRevisionId: revision.id,
          },
        });
        await this.event(tx, {
          entityId: created.id,
          action: 'RESTORED',
          to: 'APPROVED',
          actorId: actor.id,
          comment: comment ?? `Restored from version ${revision.versionNumber}`,
        });
        await this.publishApproved(tx, actor, created, context, comment);
        return tx.contentRevision.findUniqueOrThrow({ where: { id: created.id } });
      }),
    );
  }

  /** Hides a unit from students (published units are never hard-deleted), or brings it back. */
  /** Sorts a question into brief, short or broad (or back to unsorted). Owner only: it changes what students see. */
  async setQuestionType(
    actor: AdminActor,
    itemId: string,
    questionType: 'BRIEF' | 'SHORT' | 'BROAD' | null,
  ) {
    assertOwner(actor, 'To change a question type');
    const context = await this.scope.requireItem(actor, itemId);
    if (context.kind !== 'QUESTION_ANSWER') {
      throw new UnprocessableEntityException('Only a question has a question type');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.studyItem.update({ where: { id: itemId }, data: { questionType } });
      await this.touch(tx, context);
      await this.event(tx, {
        entityType: 'SECTION',
        entityId: context.sectionId,
        action: 'UNIT_TYPE_CHANGED',
        actorId: actor.id,
        comment: `unit ${itemId}: ${questionType ?? 'not sorted'}`,
      });
    });
    return { itemId, questionType };
  }

  async setArchived(
    actor: AdminActor,
    itemId: string,
    archived: boolean,
    commentInput?: string | null,
  ) {
    assertOwner(actor, 'To archive a unit');
    const comment = cleanComment(commentInput);
    const context = await this.scope.requireItem(actor, itemId);
    if ((context.archivedAt !== null) === archived) {
      throw new ConflictException(archived ? 'Already archived' : 'Not archived');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.studyItem.update({
        where: { id: itemId },
        data: { archivedAt: archived ? new Date() : null },
      });
      await this.touch(tx, context);
      await this.event(tx, {
        entityType: 'SECTION',
        entityId: context.sectionId,
        action: archived ? 'UNIT_ARCHIVED' : 'UNIT_UNARCHIVED',
        actorId: actor.id,
        comment: [`unit ${itemId}`, comment].filter(Boolean).join(': '),
      });
    });
    return { itemId, archived };
  }
}
