import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { StudyKind } from '../study/study-kinds.js';
import type { AdminActor } from './actor.js';

/** One assignment of an editor: a whole course, or one book of it. */
export interface ScopeGrant {
  courseId: string;
  bookId: string | null;
}

export interface Placement {
  courseId: string;
  bookId: string;
  sectionId: string;
}

/** Where a study unit sits, and whether it is archived. */
export interface ItemContext extends Placement {
  itemId: string;
  kind: StudyKind;
  archivedAt: Date | null;
}

/** An editor may touch a place only inside a course (or book) they are assigned to. */
export function scopeAllows(grants: readonly ScopeGrant[], place: Placement): boolean {
  return grants.some(
    (grant) =>
      grant.courseId === place.courseId && (grant.bookId === null || grant.bookId === place.bookId),
  );
}

/**
 * Decides which content a staff member may reach. The Owner reaches everything. An editor reaches
 * only what their active grants cover. Out of scope looks exactly like "does not exist" (404), so
 * an editor cannot find out what else is in the system.
 */
@Injectable()
export class ScopeService {
  constructor(private readonly prisma: PrismaService) {}

  /** The editor's current assignments (revoked grants do not count). */
  async grantsOf(actor: AdminActor): Promise<ScopeGrant[]> {
    if (actor.role === 'OWNER') return [];
    const grants = await this.prisma.staffGrant.findMany({
      where: { userId: actor.id, revokedAt: null },
      select: { scopes: { select: { courseId: true, bookId: true } } },
    });
    return grants.flatMap((grant) => grant.scopes);
  }

  async mayReach(actor: AdminActor, place: Placement): Promise<boolean> {
    if (actor.role === 'OWNER') return true;
    return scopeAllows(await this.grantsOf(actor), place);
  }

  private async require(actor: AdminActor, place: Placement, what: string): Promise<void> {
    if (!(await this.mayReach(actor, place))) throw new NotFoundException(`${what} not found`);
  }

  async sectionPlacement(sectionId: string): Promise<Placement | null> {
    const section = await this.prisma.bookSection.findUnique({
      where: { id: sectionId },
      select: { id: true, bookId: true, book: { select: { courseId: true } } },
    });
    return section
      ? { sectionId: section.id, bookId: section.bookId, courseId: section.book.courseId }
      : null;
  }

  async itemContext(itemId: string): Promise<ItemContext | null> {
    const item = await this.prisma.studyItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        kind: true,
        archivedAt: true,
        sectionId: true,
        section: { select: { bookId: true, book: { select: { courseId: true } } } },
      },
    });
    return item
      ? {
          itemId: item.id,
          kind: item.kind,
          archivedAt: item.archivedAt,
          sectionId: item.sectionId,
          bookId: item.section.bookId,
          courseId: item.section.book.courseId,
        }
      : null;
  }

  /** The unit's place, or 404 when it does not exist or the actor may not reach it. */
  async requireItem(actor: AdminActor, itemId: string): Promise<ItemContext> {
    const context = await this.itemContext(itemId);
    if (!context) throw new NotFoundException('Study unit not found');
    await this.require(actor, context, 'Study unit');
    return context;
  }

  async requireSection(actor: AdminActor, sectionId: string): Promise<Placement> {
    const place = await this.sectionPlacement(sectionId);
    if (!place) throw new NotFoundException('Section not found');
    await this.require(actor, place, 'Section');
    return place;
  }
}
