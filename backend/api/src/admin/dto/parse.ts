import { BadRequestException } from '@nestjs/common';
import { isStudyKind } from '../../study/study-kinds.js';
import {
  REVISION_STATUSES,
  isLanguage,
  type Language,
  type RevisionStatus,
} from '../revision-rules.js';
import type { DraftInput, NewUnitInput } from '../revisions.service.js';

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
    note: optionalText(object, 'note'),
    expectedUpdatedAt: expected ?? null,
  };
}

export function parseNewUnitBody(body: unknown): NewUnitInput {
  const object = asObject(body);
  refuseServerFields(object);
  if (!isStudyKind(object['kind'])) throw new BadRequestException('kind is not a known kind');
  return {
    kind: object['kind'],
    language: parseLanguage(object['language']),
    text: optionalText(object, 'text'),
    note: optionalText(object, 'note'),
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
