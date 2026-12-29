import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import {
  CONTACT_MAX,
  MESSAGE_MAX,
  MESSAGE_MIN,
  SUGGESTION_STATUSES,
  isSuggestionStatus,
  type SuggestionStatus,
} from '../suggestions/suggestion-rules.js';
import { WORK_SECTION_KEYS, WRITER_SECTION_KEYS } from './writer-rules.js';

const MAX_LINKS = 2;
const PAGE_SIZE = 25;

export interface WriterSuggestionInput {
  workSlug: string | null;
  sectionKey: string | null;
  message: string;
  contact: string | null;
  /** True when the hidden "website" field was filled in: a robot. Nothing is stored. */
  robot: boolean;
}

/** Checks what a reader sent about a writer profile. 400 for a wrong shape, 422 for unacceptable text. */
export function parseWriterSuggestion(body: unknown): WriterSuggestionInput {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Request body must be a JSON object');
  }
  const object = body as Record<string, unknown>;
  for (const field of ['status', 'reviewedAt', 'reviewedById', 'reviewNote', 'createdAt', 'id']) {
    if (field in object) throw new BadRequestException(`${field} cannot be set by a request`);
  }
  const optionalText = (value: unknown, name: string, max: number): string | null => {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string' || value.length > max) {
      throw new BadRequestException(`${name} is not valid`);
    }
    return value;
  };
  const workSlug = optionalText(object.workSlug, 'workSlug', 100);
  const sectionKey = optionalText(object.sectionKey, 'sectionKey', 60);
  if (
    sectionKey !== null &&
    !(WRITER_SECTION_KEYS as readonly string[]).includes(sectionKey) &&
    !(WORK_SECTION_KEYS as readonly string[]).includes(sectionKey)
  ) {
    throw new BadRequestException('sectionKey is not valid');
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
  return { workSlug, sectionKey, message, contact, robot };
}

export interface WriterSuggestionFilter {
  status?: SuggestionStatus;
  skip: number;
  take: number;
}

export function parseWriterSuggestionFilter(
  query: Record<string, unknown>,
): WriterSuggestionFilter {
  const one = (name: string): string | undefined => {
    const value = query[name];
    if (value === undefined || value === '') return undefined;
    if (typeof value !== 'string' || value.length > 100) {
      throw new BadRequestException(`${name} is not valid`);
    }
    return value;
  };
  const status = one('status');
  if (status !== undefined && !isSuggestionStatus(status)) {
    throw new BadRequestException(`status must be one of ${SUGGESTION_STATUSES.join(', ')}`);
  }
  const pageText = one('page');
  const page = pageText === undefined ? 1 : Number(pageText);
  if (!Number.isInteger(page) || page < 1 || page > 10_000) {
    throw new BadRequestException('page is not valid');
  }
  return {
    status: status as SuggestionStatus | undefined,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  };
}
