import { BadRequestException } from '@nestjs/common';
import { isStudyKind } from '../../study/study-kinds.js';
import {
  REVISION_STATUSES,
  isLanguage,
  type Language,
  type RevisionStatus,
} from '../revision-rules.js';
import type { DraftInput, NewUnitInput } from '../revisions.service.js';
import {
  PUBLICATION_STATUSES,
  isPublicationStatus,
  type PublicationStatus,
} from '../structure.service.js';

function asObject(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Request body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

function optionalText(object: Record<string, unknown>, field: string): string | null | undefined {
  if (!(field in object)) return undefined;
  const value = object[field];
  if (value === null) return null;
  if (typeof value !== 'string') throw new BadRequestException(`${field} must be text or null`);
  return value;
}

/** Fields that no request may carry: the server alone decides statuses, authors and reviewers. */
const FORBIDDEN_FIELDS = [
  'status',
  'authorId',
  'reviewedById',
  'reviewerName',
  'origin',
  'publishedAt',
];

function refuseServerFields(object: Record<string, unknown>): void {
  for (const field of FORBIDDEN_FIELDS) {
    if (field in object) throw new BadRequestException(`${field} cannot be set by a request`);
  }
}

export function parseLanguage(value: unknown): Language {
  if (!isLanguage(value)) throw new BadRequestException("language must be 'en' or 'bn'");
  return value;
}

export function parseId(value: unknown, name = 'id'): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 100) {
    throw new BadRequestException(`${name} is not valid`);
  }
  return value;
}

export function parseDraftBody(body: unknown): DraftInput {
  const object = asObject(body);
  refuseServerFields(object);
  const expected = optionalText(object, 'expectedUpdatedAt');
  return {
    text: optionalText(object, 'text'),
    html: optionalText(object, 'html'),
    note: optionalText(object, 'note'),
    example: optionalText(object, 'example'),
    expectedUpdatedAt: expected ?? null,
  };
}

const QUESTION_TYPES = ['BRIEF', 'SHORT', 'BROAD'] as const;
export type QuestionTypeName = (typeof QUESTION_TYPES)[number];

export function parseQuestionType(value: unknown): QuestionTypeName | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && (QUESTION_TYPES as readonly string[]).includes(value)) {
    return value as QuestionTypeName;
  }
  throw new BadRequestException("questionType must be 'BRIEF', 'SHORT' or 'BROAD'");
}

export function parseQuestionTypeBody(body: unknown): QuestionTypeName | null {
  return parseQuestionType(asObject(body)['questionType']);
}

export function parseNewUnitBody(body: unknown): NewUnitInput {
  const object = asObject(body);
  refuseServerFields(object);
  if (!isStudyKind(object['kind'])) throw new BadRequestException('kind is not a known kind');
  return {
    questionType: parseQuestionType(object['questionType']),
    kind: object['kind'],
    language: parseLanguage(object['language']),
    text: optionalText(object, 'text'),
    html: optionalText(object, 'html'),
    note: optionalText(object, 'note'),
    example: optionalText(object, 'example'),
  };
}

/** The optional comment that goes with an action (a rejection needs one; the service checks). */
export function parseComment(body: unknown): string | null {
  if (body === undefined || body === null) return null;
  const object = asObject(body);
  refuseServerFields(object);
  return optionalText(object, 'comment') ?? null;
}

export function parseArchiveBody(body: unknown): string | null {
  return parseComment(body);
}

export function parseStatuses(value: unknown): RevisionStatus[] | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string') throw new BadRequestException('status must be a list of statuses');
  const statuses = value.split(',').map((part) => part.trim());
  for (const status of statuses) {
    if (!(REVISION_STATUSES as readonly string[]).includes(status)) {
      throw new BadRequestException(`Unknown status ${status}`);
    }
  }
  return statuses as RevisionStatus[];
}

// ---------- staff management ----------

function parseScopes(value: unknown): { courseId: string; bookId: string | null }[] {
  if (!Array.isArray(value)) throw new BadRequestException('scopes must be a list');
  return value.map((entry) => {
    const object = asObject(entry);
    const bookId = object['bookId'];
    return {
      courseId: parseId(object['courseId'], 'courseId'),
      bookId: bookId === undefined || bookId === null ? null : parseId(bookId, 'bookId'),
    };
  });
}

export function parseInviteBody(body: unknown) {
  const object = asObject(body);
  for (const field of ['role', 'userId', 'status', 'grantedById', 'acceptedAt', 'revokedAt']) {
    if (field in object) throw new BadRequestException(`${field} cannot be set by a request`);
  }
  if (typeof object['email'] !== 'string') throw new BadRequestException('email is required');
  return { email: object['email'], scopes: parseScopes(object['scopes']) };
}

export function parseScopesBody(body: unknown) {
  return parseScopes(asObject(body)['scopes']);
}

// ---------- structure editing ----------

const BOOK_TEXT_FIELDS = [
  'titleEn',
  'titleBn',
  'author',
  'publisher',
  'edition',
  'description',
  'genre',
] as const;
const SECTION_TEXT_FIELDS = ['titleEn', 'titleBn', 'subtitleEn', 'subtitleBn'] as const;

function textFields(
  object: Record<string, unknown>,
  allowed: readonly string[],
  extra: readonly string[],
): Record<string, string | null> {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key) && !extra.includes(key)) {
      throw new BadRequestException(`${key} cannot be set here`);
    }
  }
  const out: Record<string, string | null> = {};
  for (const key of allowed) {
    if (!(key in object)) continue;
    const value = object[key];
    if (value !== null && typeof value !== 'string') {
      throw new BadRequestException(`${key} must be text or null`);
    }
    out[key] = value;
  }
  return out;
}

function parseExpected(object: Record<string, unknown>): string {
  const value = object['expectedUpdatedAt'];
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new BadRequestException('expectedUpdatedAt is required');
  }
  return value;
}

export function parseBookFields(body: unknown, forCreate: boolean) {
  const object = asObject(body);
  const fields: Record<string, string | number | null> = textFields(
    object,
    BOOK_TEXT_FIELDS,
    forCreate ? ['publicationYear'] : ['publicationYear', 'expectedUpdatedAt'],
  );
  if ('publicationYear' in object) {
    const year = object['publicationYear'];
    if (year !== null && typeof year !== 'number') {
      throw new BadRequestException('publicationYear must be a number or null');
    }
    fields['publicationYear'] = year;
  }
  return { fields, expectedUpdatedAt: forCreate ? '' : parseExpected(object) };
}

export function parseSectionFields(body: unknown, forCreate: boolean) {
  const object = asObject(body);
  const fields = textFields(object, SECTION_TEXT_FIELDS, forCreate ? [] : ['expectedUpdatedAt']);
  return { fields, expectedUpdatedAt: forCreate ? '' : parseExpected(object) };
}

export function parseStatusBody(body: unknown): PublicationStatus {
  const status = asObject(body)['status'];
  if (!isPublicationStatus(status)) {
    throw new BadRequestException(`status must be one of ${PUBLICATION_STATUSES.join(', ')}`);
  }
  return status;
}

export function parseMoveBody(body: unknown): 'up' | 'down' {
  const direction = asObject(body)['direction'];
  if (direction !== 'up' && direction !== 'down') {
    throw new BadRequestException("direction must be 'up' or 'down'");
  }
  return direction;
}

/** A new Studio section: its English name (required) and optional Bangla name. */
export function parseStudioSectionBody(body: unknown) {
  const object = asObject(body);
  return {
    fields: textFields(object, ['titleEn', 'titleBn'], []),
  };
}

/** A rename: the names to change and the `updatedAt` the page started from. */
export function parseStudioRenameBody(body: unknown) {
  const object = asObject(body);
  return {
    fields: textFields(object, ['titleEn', 'titleBn'], ['expectedUpdatedAt']),
    expectedUpdatedAt: parseExpected(object),
  };
}

/** One language of a section: the formatted text, and the `updatedAt` of the draft it started from. */
export function parseStudioContentBody(body: unknown) {
  const object = asObject(body);
  refuseServerFields(object);
  for (const key of Object.keys(object)) {
    if (key !== 'html' && key !== 'expectedUpdatedAt') {
      throw new BadRequestException(`${key} cannot be set here`);
    }
  }
  const html = object['html'];
  if (typeof html !== 'string') throw new BadRequestException('html must be text');
  const expected = optionalText(object, 'expectedUpdatedAt');
  return { html, expectedUpdatedAt: expected ?? null };
}

export function parseReorderBody(body: unknown): string[] {
  const ids = asObject(body)['sectionIds'];
  if (!Array.isArray(ids) || ids.length > 500 || ids.some((id) => typeof id !== 'string')) {
    throw new BadRequestException('sectionIds must be a list of section ids');
  }
  return ids as string[];
}

export function parseConfirmBody(body: unknown): boolean {
  return asObject(body)['confirm'] === true;
}
