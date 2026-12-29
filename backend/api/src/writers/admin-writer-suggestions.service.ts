import { Injectable, NotFoundException } from '@nestjs/common';
import { assertOwner, type AdminActor } from '../admin/actor.js';
import { PrismaService } from '../database/prisma.service.js';
import type { DecisionInput } from '../suggestions/suggestion-rules.js';
import type { WriterSuggestionFilter } from './writer-suggestions.js';

const INCLUDE = {
  writer: { select: { id: true, slug: true, name: true } },
  work: { select: { id: true, slug: true, title: true } },
} as const;

/** The Owner's inbox of reader suggestions about writer profiles. Deciding never edits a profile. */
@Injectable()
export class AdminWriterSuggestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: AdminActor, filter: WriterSuggestionFilter) {
    assertOwner(actor, 'The writer suggestion inbox');
    const where = filter.status ? { status: filter.status } : {};
    const [items, total, counts] = await Promise.all([
      this.prisma.writerSuggestion.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: filter.skip,
        take: filter.take,
        include: INCLUDE,
      }),
      this.prisma.writerSuggestion.count({ where }),
      this.prisma.writerSuggestion.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const statusCounts: Record<string, number> = {
      PENDING: 0,
      ACCEPTED: 0,
      REJECTED: 0,
      IMPLEMENTED: 0,
    };
    for (const entry of counts) statusCounts[entry.status] = entry._count._all;
    return {
      items,
      total,
      pageSize: filter.take,
      page: Math.floor(filter.skip / filter.take) + 1,
      statusCounts,
    };
  }

  /** Records the decision (and a private note). Only the suggestion row changes. */
  async decide(actor: AdminActor, id: string, input: DecisionInput) {
    assertOwner(actor, 'Deciding on a writer suggestion');
    const current = await this.prisma.writerSuggestion.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!current) throw new NotFoundException('Suggestion not found');
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.writerSuggestion.update({
        where: { id },
        data: {
          status: input.status,
          ...(input.reviewNote !== undefined ? { reviewNote: input.reviewNote } : {}),
          reviewedAt: input.status === 'PENDING' ? null : new Date(),
          reviewedById: input.status === 'PENDING' ? null : actor.id,
        },
        include: INCLUDE,
      });
      await tx.contentEvent.create({
        data: {
          entityType: 'SUGGESTION',
          entityId: id,
          action: 'decided',
          fromStatus: current.status,
          toStatus: input.status,
          actorId: actor.id,
        },
      });
      return row;
    });
  }
}
