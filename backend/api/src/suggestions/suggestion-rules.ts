import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import { isStudyKind } from '../study/study-kinds.js';

export const SUGGESTION_STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED', 'IMPLEMENTED'] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export function isSuggestionStatus(value: unknown): value is SuggestionStatus {
  return typeof value === 'string' && (SUGGESTION_STATUSES as readonly string[]).includes(value);
}

export const MESSAGE_MIN = 5;
export const MESSAGE_MAX = 3000;
export const CONTACT_MAX = 200;
export const NOTE_MAX = 3000;
const MAX_LINKS = 2;

export interface SubmissionInput {
  bookId: string;
  sectionId: string | null;
  kind: string | null;
  message: string;
  contact: string | null;
  /** True when the hidden "website" field was filled in: a robot. Nothing is stored. */
  robot: boolean;
}

function asObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Request body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

function id(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 100) {
    throw new BadRequestException(`${name} is not valid`);
  }
  return value;
}

function optionalId(value: unknown, name: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  return id(value, name);
}

/** Fields the server alone decides. A request that carries one is refused. */
const SERVER_FIELDS = ['status', 'reviewedAt', 'reviewedById', 'reviewNote', 'createdAt', 'id'];

/** Checks what a reader sent. Throws 400 for a wrong shape and 422 for text that cannot be accepted. */
export function parseSubmission(body: unknown): SubmissionInput {
  const object = asObject(body);
  for (const field of SERVER_FIELDS) {
    if (field in object) throw new BadRequestException(`${field} cannot be set by a request`);
  }
  const bookId = id(object.bookId, 'bookId');
  const sectionId = optionalId(object.sectionId, 'sectionId');
  let kind: string | null = null;
  if (object.kind !== undefined && object.kind !== null && object.kind !== '') {
    if (!isStudyKind(object.kind)) throw new BadRequestException('kind is not valid');
    kind = object.kind;
  }
  if (typeof object.message !== 'string') throw new BadRequestException('message must be text');
  const message = object.message.trim();
  if (message.length < MESSAGE_MIN) {
    throw new UnprocessableEntityException(`Please write at least ${MESSAGE_MIN} characters`);
  }
  if (message.length > MESSAGE_MAX) {
    throw new UnprocessableEntityException(`Please keep it under ${MESSAGE_MAX} characters`);
  }
  if ((message.match(/https?:\/\//gi) ?? []).length > MAX_LINKS) {
    throw new UnprocessableEntityException('Please do not include more than two links');
  }
  let contact: string | null = null;
  if (object.contact !== undefined && object.contact !== null) {
    if (typeof object.contact !== 'string') throw new BadRequestException('contact must be text');
    contact = object.contact.trim() || null;
    if (contact && contact.length > CONTACT_MAX) {
      throw new UnprocessableEntityException(`Contact must be at most ${CONTACT_MAX} characters`);
    }
  }
  const trap = object.website;
  const robot = typeof trap === 'string' && trap.trim().length > 0;
  return { bookId, sectionId, kind, message, contact, robot };
}

export interface DecisionInput {
  status: SuggestionStatus;
  /** undefined: leave the note as it is; null: clear it. */
  reviewNote: string | null | undefined;
}

export function parseDecision(body: unknown): DecisionInput {
  const object = asObject(body);
  if (!isSuggestionStatus(object.status)) {
    throw new BadRequestException(`status must be one of ${SUGGESTION_STATUSES.join(', ')}`);
  }
  let reviewNote: string | null | undefined;
  if ('reviewNote' in object) {
    if (object.reviewNote === null) reviewNote = null;
    else if (typeof object.reviewNote !== 'string') {
      throw new BadRequestException('reviewNote must be text or null');
    } else {
      reviewNote = object.reviewNote.trim() || null;
      if (reviewNote && reviewNote.length > NOTE_MAX) {
        throw new UnprocessableEntityException(`The note must be at most ${NOTE_MAX} characters`);
      }
    }
  }
  return { status: object.status, reviewNote };
}

export interface ListFilter {
  status?: SuggestionStatus;
  levelId?: string;
  courseId?: string;
  bookId?: string;
  sectionId?: string;
  kind?: string;
  skip: number;
  take: number;
}

const PAGE_SIZE = 25;

function one(query: Record<string, unknown>, name: string): string | undefined {
  const value = query[name];
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || value.length > 100) {
    throw new BadRequestException(`${name} is not valid`);
  }
  return value;
}

export function parseListFilter(query: Record<string, unknown>): ListFilter {
  const status = one(query, 'status');
  if (status !== undefined && !isSuggestionStatus(status)) {
    throw new BadRequestException(`status must be one of ${SUGGESTION_STATUSES.join(', ')}`);
  }
  const kind = one(query, 'kind');
  if (kind !== undefined && !isStudyKind(kind)) throw new BadRequestException('kind is not valid');
  const pageText = one(query, 'page');
  const page = pageText === undefined ? 1 : Number(pageText);
  if (!Number.isInteger(page) || page < 1 || page > 10_000) {
    throw new BadRequestException('page is not valid');
  }
  return {
    status: status as SuggestionStatus | undefined,
    levelId: one(query, 'levelId'),
    courseId: one(query, 'courseId'),
    bookId: one(query, 'bookId'),
    sectionId: one(query, 'sectionId'),
    kind,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  };
}

/**
 * A small in-memory brake against floods from one address: at most `max` suggestions per window.
 * One API process, so it forgets on restart; it is a spam brake, not a security boundary.
 */
export class SubmissionLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly max = 5,
    private readonly windowMs = 10 * 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** Returns true when this visitor may submit now (and counts it). */
  allow(visitor: string): boolean {
    const time = this.now();
    const recent = (this.hits.get(visitor) ?? []).filter((t) => t > time - this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(visitor, recent);
      return false;
    }
    recent.push(time);
    this.hits.set(visitor, recent);
    if (this.hits.size > 20_000) this.hits.clear(); // under attack: forget rather than grow
    return true;
  }
}
