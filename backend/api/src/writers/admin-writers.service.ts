import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { assertOwner, type AdminActor } from '../admin/actor.js';
import { sanitiseHtml } from '../common/rich-text.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { IMAGE_ID } from '../study-images/image-rules.js';
import type {
  parseExamQuestion,
  parseImage,
  parseReference,
  parseTimelineEvent,
  parseWork,
  parseWriter,
} from './writer-fields.js';
import {
  WORK_SECTION_KEYS,
  WRITER_SECTION_KEYS,
  missingImageFields,
  type WriterSectionKey,
  type WorkSectionKey,
} from './writer-rules.js';

type Tx = Prisma.TransactionClient;
type RichContent = { html: string | null; text: string | null };

/**
 * Owner-only writing of Writer Profiles. Every method checks the Owner role again (the route guard
 * is the first check, this is the second), and every change is written to the audit log.
 */
@Injectable()
export class AdminWritersService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------------------------

  async list(actor: AdminActor) {
    assertOwner(actor, 'Writer profiles');
    const rows = await this.prisma.writer.findMany({
      orderBy: { sortName: 'asc' },
      select: {
        id: true,
        slug: true,
        name: true,
        nationality: true,
        status: true,
        featured: true,
        publishedAt: true,
        updatedAt: true,
        _count: { select: { works: true, images: true, sections: true } },
      },
    });
    return rows.map(({ _count, ...writer }) => ({
      ...writer,
      workCount: _count.works,
      imageCount: _count.images,
      sectionCount: _count.sections,
    }));
  }

  /** One writer with everything, drafts included, plus what is still missing. */
  async get(actor: AdminActor, id: string) {
    assertOwner(actor, 'Writer profiles');
    const writer = await this.prisma.writer.findUnique({
      where: { id },
      include: {
        sections: true,
        images: { orderBy: [{ sequence: 'asc' }, { createdAt: 'asc' }] },
        works: {
          orderBy: [{ genre: 'asc' }, { sequence: 'asc' }, { title: 'asc' }],
          include: { sections: { select: { key: true } } },
        },
        timeline: { orderBy: [{ sortYear: 'asc' }, { sequence: 'asc' }] },
        references: { orderBy: { sequence: 'asc' } },
        examQuestions: { orderBy: [{ type: 'asc' }, { sequence: 'asc' }] },
      },
    });
    if (!writer) throw new NotFoundException('Writer not found');
    const present = new Set(writer.sections.filter((s) => s.text).map((s) => s.key));
    return {
      ...writer,
      missingSections: WRITER_SECTION_KEYS.filter((key) => !present.has(key)),
      images: writer.images.map((image) => ({
        ...image,
        path: `/study-images/${image.imageId}`,
        missing: missingImageFields(image),
      })),
    };
  }

  /** One work with the text of each of its page sections (drafts included). */
  async getWork(actor: AdminActor, workId: string) {
    assertOwner(actor, 'Writer profiles');
    const work = await this.prisma.writerWork.findUnique({
      where: { id: workId },
      include: { sections: true, writer: { select: { name: true, slug: true } } },
    });
    if (!work) throw new NotFoundException('Work not found');
    const { writer, ...rest } = work;
    return { ...rest, writerName: writer.name, writerSlug: writer.slug };
  }

  // ---------------------------------------------------------------------------------------------
  // Writers
  // ---------------------------------------------------------------------------------------------

  async create(actor: AdminActor, fields: ReturnType<typeof parseWriter>) {
    assertOwner(actor, 'Creating a writer profile');
    const created = await this.prisma.$transaction(async (tx) => {
      const writer = await tx.writer
        .create({
          data: {
            ...(fields as Prisma.WriterUncheckedCreateInput),
            createdById: actor.id,
            updatedById: actor.id,
          },
        })
        .catch(this.conflict('A writer with this web address already exists'));
      await this.audit(tx, writer.id, 'WRITER_CREATED', actor.id, writer.name);
      return writer;
    });
    return { id: created.id, slug: created.slug };
  }

  async update(actor: AdminActor, id: string, fields: ReturnType<typeof parseWriter>) {
    assertOwner(actor, 'Editing a writer profile');
    return this.prisma.$transaction(async (tx) => {
      const current = await this.mustFind(tx, id);
      const periods = fields.periods ?? current.periods;
      const categories = fields.categories ?? current.categories;
      if (current.status === 'PUBLISHED' && (periods.length === 0 || categories.length === 0)) {
        throw new UnprocessableEntityException(
          'A published writer needs at least one period and one category. Unpublish first.',
        );
      }
      if (fields.slug && fields.slug !== current.slug && current.status === 'PUBLISHED') {
        throw new ConflictException('The web address of a published writer cannot change');
      }
      const writer = await tx.writer
        .update({
          where: { id },
          data: { ...(fields as Prisma.WriterUncheckedUpdateInput), updatedById: actor.id },
        })
        .catch(this.conflict('A writer with this web address already exists'));
      await this.audit(tx, id, 'WRITER_UPDATED', actor.id, Object.keys(fields).join(', '));
      return { id: writer.id, slug: writer.slug, updatedAt: writer.updatedAt };
    });
  }

  async remove(actor: AdminActor, id: string) {
    assertOwner(actor, 'Deleting a writer profile');
    await this.prisma.$transaction(async (tx) => {
      const current = await this.mustFind(tx, id);
      await tx.writer.delete({ where: { id } });
      await this.audit(tx, id, 'WRITER_DELETED', actor.id, current.name);
    });
  }

  /** Publishing needs the basics and a written introduction; the other sections can follow. */
  async publish(actor: AdminActor, id: string) {
    assertOwner(actor, 'Publishing a writer profile');
    return this.prisma.$transaction(async (tx) => {
      const writer = await tx.writer.findUnique({
        where: { id },
        include: { sections: { where: { key: 'introduction' }, select: { text: true } } },
      });
      if (!writer) throw new NotFoundException('Writer not found');
      const problems: string[] = [];
      if (writer.periods.length === 0) problems.push('choose at least one literary period');
      if (writer.categories.length === 0) problems.push('choose at least one category');
      if (!writer.sections[0]?.text) problems.push('write the Introduction section');
      if (problems.length > 0) {
        throw new UnprocessableEntityException(`Cannot publish yet: ${problems.join('; ')}.`);
      }
      const published = await tx.writer.update({
        where: { id },
        data: {
          status: 'PUBLISHED',
          publishedAt: writer.publishedAt ?? new Date(),
          updatedById: actor.id,
        },
        select: { id: true, slug: true, status: true, publishedAt: true },
      });
      await this.audit(tx, id, 'WRITER_PUBLISHED', actor.id, null, writer.status, 'PUBLISHED');
      return published;
    });
  }

  async unpublish(actor: AdminActor, id: string) {
    assertOwner(actor, 'Unpublishing a writer profile');
    return this.prisma.$transaction(async (tx) => {
      const writer = await this.mustFind(tx, id);
      const done = await tx.writer.update({
        where: { id },
        data: { status: 'DRAFT', featured: false, updatedById: actor.id },
        select: { id: true, slug: true, status: true },
      });
      await this.audit(tx, id, 'WRITER_UNPUBLISHED', actor.id, null, writer.status, 'DRAFT');
      return done;
    });
  }

  // ---------------------------------------------------------------------------------------------
  // The 15 sections
  // ---------------------------------------------------------------------------------------------

  async saveSection(actor: AdminActor, id: string, key: WriterSectionKey, content: RichContent) {
    assertOwner(actor, 'Editing a writer profile');
    return this.prisma.$transaction(async (tx) => {
      await this.mustFind(tx, id);
      const section = await tx.writerSection.upsert({
        where: { writerId_key: { writerId: id, key } },
        create: { writerId: id, key, html: content.html, text: content.text },
        update: { html: content.html, text: content.text },
        select: { key: true, updatedAt: true },
      });
      await tx.writer.update({ where: { id }, data: { updatedById: actor.id } });
      await this.audit(tx, id, 'WRITER_SECTION_SAVED', actor.id, key);
      return section;
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Pictures
  // ---------------------------------------------------------------------------------------------

  async addImage(actor: AdminActor, writerId: string, fields: ReturnType<typeof parseImage>) {
    assertOwner(actor, 'Adding a picture');
    const imageId = String(fields.imageId ?? '');
    if (!IMAGE_ID.test(imageId)) throw new UnprocessableEntityException('imageId is not valid');
    return this.prisma.$transaction(async (tx) => {
      await this.mustFind(tx, writerId);
      const stored = await tx.studyImage.findUnique({
        where: { id: imageId },
        select: { id: true },
      });
      if (!stored) throw new UnprocessableEntityException('That picture was not uploaded');
      this.checkVerified(fields, null);
      if (fields.isPrimary) await this.clearPrimary(tx, writerId);
      const image = await tx.writerImage
        .create({
          data: {
            ...(fields as Prisma.WriterImageUncheckedCreateInput),
            writerId,
            sequence: fields.sequence ?? (await this.nextSequence(tx, 'writerImage', writerId)),
          },
        })
        .catch(this.conflict('This picture is already on this writer'));
      await this.audit(tx, writerId, 'WRITER_IMAGE_ADDED', actor.id, image.id);
      return { id: image.id };
    });
  }

  async updateImage(actor: AdminActor, rowId: string, fields: ReturnType<typeof parseImage>) {
    assertOwner(actor, 'Changing a picture');
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.writerImage.findUnique({ where: { id: rowId } });
      if (!current) throw new NotFoundException('Picture not found');
      const merged = { ...current, ...fields };
      if ((fields.isPrimary ?? current.isPrimary) && merged.role !== 'PORTRAIT') {
        throw new UnprocessableEntityException('Only a portrait can be the main picture');
      }
      this.checkVerified(fields, current);
      if (fields.isPrimary) await this.clearPrimary(tx, current.writerId, rowId);
      await tx.writerImage.update({
        where: { id: rowId },
        data: fields as Prisma.WriterImageUncheckedUpdateInput,
      });
      await this.audit(tx, current.writerId, 'WRITER_IMAGE_CHANGED', actor.id, rowId);
      return { id: rowId };
    });
  }

  async removeImage(actor: AdminActor, rowId: string) {
    assertOwner(actor, 'Removing a picture');
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.writerImage.findUnique({ where: { id: rowId } });
      if (!current) throw new NotFoundException('Picture not found');
      await tx.writerImage.delete({ where: { id: rowId } });
      await this.audit(tx, current.writerId, 'WRITER_IMAGE_REMOVED', actor.id, rowId);
    });
  }

  /** "Licence verified" is a statement by the Owner, so the record behind it must be complete. */
  private checkVerified(
    fields: ReturnType<typeof parseImage>,
    current: { altText: string | null; sourceName: string | null; licence: string | null } | null,
  ) {
    if (fields.licenceVerified !== true) return;
    const after = {
      altText: fields.altText !== undefined ? fields.altText : (current?.altText ?? null),
      sourceName:
        fields.sourceName !== undefined ? fields.sourceName : (current?.sourceName ?? null),
      licence: fields.licence !== undefined ? fields.licence : (current?.licence ?? null),
    };
    const missing = [
      !after.altText && 'alt text',
      !after.sourceName && 'source',
      !after.licence && 'licence',
    ].filter(Boolean);
    if (missing.length > 0) {
      throw new UnprocessableEntityException(
        `The licence cannot be marked verified until the ${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} filled in.`,
      );
    }
  }

  private async clearPrimary(tx: Tx, writerId: string, exceptRowId?: string) {
    await tx.writerImage.updateMany({
      where: { writerId, isPrimary: true, ...(exceptRowId ? { id: { not: exceptRowId } } : {}) },
      data: { isPrimary: false },
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Works
  // ---------------------------------------------------------------------------------------------

  async addWork(actor: AdminActor, writerId: string, fields: ReturnType<typeof parseWork>) {
    assertOwner(actor, 'Adding a work');
    return this.prisma.$transaction(async (tx) => {
      await this.mustFind(tx, writerId);
      await this.checkBook(tx, fields.bookId);
      const work = await tx.writerWork
        .create({
          data: {
            ...(fields as Prisma.WriterWorkUncheckedCreateInput),
            writerId,
            sequence: fields.sequence ?? (await this.nextSequence(tx, 'writerWork', writerId)),
          },
        })
        .catch(this.conflict('This writer already has a work with this title or web address'));
      await this.audit(tx, writerId, 'WRITER_WORK_ADDED', actor.id, work.title);
      return { id: work.id, slug: work.slug };
    });
  }

  async updateWork(actor: AdminActor, workId: string, fields: ReturnType<typeof parseWork>) {
    assertOwner(actor, 'Changing a work');
    return this.prisma.$transaction(async (tx) => {
      const current = await this.mustFindWork(tx, workId);
      await this.checkBook(tx, fields.bookId);
      if (fields.slug && fields.slug !== current.slug && current.status === 'PUBLISHED') {
        throw new ConflictException('The web address of a published work cannot change');
      }
      const work = await tx.writerWork
        .update({ where: { id: workId }, data: fields as Prisma.WriterWorkUncheckedUpdateInput })
        .catch(this.conflict('This writer already has a work with this title or web address'));
      await this.audit(tx, current.writerId, 'WRITER_WORK_CHANGED', actor.id, work.title);
      return { id: work.id, slug: work.slug };
    });
  }

  async removeWork(actor: AdminActor, workId: string) {
    assertOwner(actor, 'Removing a work');
    await this.prisma.$transaction(async (tx) => {
      const current = await this.mustFindWork(tx, workId);
      await tx.writerWork.delete({ where: { id: workId } });
      await this.audit(tx, current.writerId, 'WRITER_WORK_REMOVED', actor.id, current.title);
    });
  }

  async setWorkStatus(actor: AdminActor, workId: string, publish: boolean) {
    assertOwner(actor, publish ? 'Publishing a work' : 'Unpublishing a work');
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.writerWork.findUnique({
        where: { id: workId },
        include: { sections: { where: { key: 'introduction' }, select: { text: true } } },
      });
      if (!current) throw new NotFoundException('Work not found');
      if (publish && !current.sections[0]?.text) {
        throw new UnprocessableEntityException('Cannot publish yet: write the Introduction first.');
      }
      const status = publish ? ('PUBLISHED' as const) : ('DRAFT' as const);
      await tx.writerWork.update({ where: { id: workId }, data: { status } });
      await this.audit(
        tx,
        current.writerId,
        publish ? 'WRITER_WORK_PUBLISHED' : 'WRITER_WORK_UNPUBLISHED',
        actor.id,
        current.title,
        current.status,
        status,
      );
      return { id: workId, status };
    });
  }

  async saveWorkSection(
    actor: AdminActor,
    workId: string,
    key: WorkSectionKey,
    content: RichContent,
  ) {
    assertOwner(actor, 'Editing a work');
    return this.prisma.$transaction(async (tx) => {
      const work = await this.mustFindWork(tx, workId);
      const section = await tx.writerWorkSection.upsert({
        where: { workId_key: { workId, key } },
        create: { workId, key, html: content.html, text: content.text },
        update: { html: content.html, text: content.text },
        select: { key: true, updatedAt: true },
      });
      await this.audit(
        tx,
        work.writerId,
        'WRITER_WORK_SECTION_SAVED',
        actor.id,
        `${work.title}: ${key}`,
      );
      return section;
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Timeline, references, practice questions (all the same shape)
  // ---------------------------------------------------------------------------------------------

  async addTimelineEvent(
    actor: AdminActor,
    writerId: string,
    fields: ReturnType<typeof parseTimelineEvent>,
  ) {
    return this.addChild(actor, writerId, 'timeline', 'writerTimelineEvent', fields);
  }
  async updateTimelineEvent(
    actor: AdminActor,
    id: string,
    fields: ReturnType<typeof parseTimelineEvent>,
  ) {
    return this.changeChild(actor, id, 'timeline', 'writerTimelineEvent', fields);
  }
  async removeTimelineEvent(actor: AdminActor, id: string) {
    return this.deleteChild(actor, id, 'timeline', 'writerTimelineEvent');
  }

  async addReference(
    actor: AdminActor,
    writerId: string,
    fields: ReturnType<typeof parseReference>,
  ) {
    return this.addChild(actor, writerId, 'reference', 'writerReference', fields);
  }
  async updateReference(actor: AdminActor, id: string, fields: ReturnType<typeof parseReference>) {
    return this.changeChild(actor, id, 'reference', 'writerReference', fields);
  }
  async removeReference(actor: AdminActor, id: string) {
    return this.deleteChild(actor, id, 'reference', 'writerReference');
  }

  async addExamQuestion(
    actor: AdminActor,
    writerId: string,
    fields: ReturnType<typeof parseExamQuestion>,
  ) {
    this.checkQuestion(fields, null);
    return this.addChild(actor, writerId, 'question', 'writerExamQuestion', fields);
  }
  async updateExamQuestion(
    actor: AdminActor,
    id: string,
    fields: ReturnType<typeof parseExamQuestion>,
  ) {
    assertOwner(actor, 'Changing a question');
    const current = await this.prisma.writerExamQuestion.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Question not found');
    this.checkQuestion(fields, current);
    return this.changeChild(actor, id, 'question', 'writerExamQuestion', fields);
  }
  async removeExamQuestion(actor: AdminActor, id: string) {
    return this.deleteChild(actor, id, 'question', 'writerExamQuestion');
  }

  /** A question is "source verified" only when the Owner says where it comes from. */
  private checkQuestion(
    fields: ReturnType<typeof parseExamQuestion>,
    current: { sourceVerified: boolean; sourceNote: string | null } | null,
  ) {
    const verified = fields.sourceVerified ?? current?.sourceVerified ?? false;
    const note =
      fields.sourceNote !== undefined ? fields.sourceNote : (current?.sourceNote ?? null);
    if (verified && !note) {
      throw new UnprocessableEntityException(
        'To mark a question as source-verified, write where it comes from in the source note.',
      );
    }
  }

  private async addChild(
    actor: AdminActor,
    writerId: string,
    label: string,
    model: ChildModel,
    fields: Record<string, unknown>,
  ) {
    assertOwner(actor, 'Editing a writer profile');
    return this.prisma.$transaction(async (tx) => {
      await this.mustFind(tx, writerId);
      const delegate = tx[model] as unknown as ChildDelegate;
      const row = await delegate.create({
        data: {
          ...fields,
          writerId,
          sequence: fields['sequence'] ?? (await this.nextSequence(tx, model, writerId)),
        },
        select: { id: true },
      });
      await this.audit(tx, writerId, `WRITER_${label.toUpperCase()}_ADDED`, actor.id, row.id);
      return row;
    });
  }

  private async changeChild(
    actor: AdminActor,
    id: string,
    label: string,
    model: ChildModel,
    fields: Record<string, unknown>,
  ) {
    assertOwner(actor, 'Editing a writer profile');
    return this.prisma.$transaction(async (tx) => {
      const delegate = tx[model] as unknown as ChildDelegate;
      const current = await delegate.findUnique({
        where: { id },
        select: { id: true, writerId: true },
      });
      if (!current) throw new NotFoundException('Not found');
      await delegate.update({ where: { id }, data: fields, select: { id: true } });
      await this.audit(tx, current.writerId, `WRITER_${label.toUpperCase()}_CHANGED`, actor.id, id);
      return { id };
    });
  }

  private async deleteChild(actor: AdminActor, id: string, label: string, model: ChildModel) {
    assertOwner(actor, 'Editing a writer profile');
    await this.prisma.$transaction(async (tx) => {
      const delegate = tx[model] as unknown as ChildDelegate;
      const current = await delegate.findUnique({
        where: { id },
        select: { id: true, writerId: true },
      });
      if (!current) throw new NotFoundException('Not found');
      await delegate.delete({ where: { id } });
      await this.audit(tx, current.writerId, `WRITER_${label.toUpperCase()}_REMOVED`, actor.id, id);
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------------------------

  private async mustFind(tx: Tx, id: string) {
    const writer = await tx.writer.findUnique({ where: { id } });
    if (!writer) throw new NotFoundException('Writer not found');
    return writer;
  }

  private async mustFindWork(tx: Tx, id: string) {
    const work = await tx.writerWork.findUnique({ where: { id } });
    if (!work) throw new NotFoundException('Work not found');
    return work;
  }

  /** A work may link to an existing library page; the page must exist. */
  private async checkBook(tx: Tx, bookId: string | null | undefined) {
    if (!bookId) return;
    const book = await tx.book.findUnique({ where: { id: bookId }, select: { id: true } });
    if (!book) throw new UnprocessableEntityException('That library page (bookId) does not exist');
  }

  private async nextSequence(tx: Tx, model: SequencedModel, writerId: string): Promise<number> {
    const delegate = tx[model] as unknown as {
      aggregate: (args: unknown) => Promise<{ _max: { sequence: number | null } }>;
    };
    const result = await delegate.aggregate({ where: { writerId }, _max: { sequence: true } });
    return (result._max.sequence ?? 0) + 1;
  }

  /** Turns a unique-constraint failure into a readable 409. */
  private conflict(message: string) {
    return (error: unknown): never => {
      if ((error as { code?: string })?.code === 'P2002') throw new ConflictException(message);
      throw error;
    };
  }

  private async audit(
    tx: Tx,
    writerId: string,
    action: string,
    actorId: string,
    comment: string | null,
    from: string | null = null,
    to: string | null = null,
  ) {
    await tx.contentEvent.create({
      data: {
        entityType: 'WRITER',
        entityId: writerId,
        action,
        actorId,
        comment: comment?.slice(0, 500) ?? null,
        fromStatus: from,
        toStatus: to,
      },
    });
  }
}

type ChildModel = 'writerTimelineEvent' | 'writerReference' | 'writerExamQuestion';
type SequencedModel = ChildModel | 'writerImage' | 'writerWork';
interface ChildDelegate {
  create: (args: unknown) => Promise<{ id: string }>;
  update: (args: unknown) => Promise<{ id: string }>;
  delete: (args: unknown) => Promise<unknown>;
  findUnique: (args: unknown) => Promise<{ id: string; writerId: string } | null>;
}

// Re-exported so the controller and tests share one list of keys.
export { WORK_SECTION_KEYS, sanitiseHtml };
