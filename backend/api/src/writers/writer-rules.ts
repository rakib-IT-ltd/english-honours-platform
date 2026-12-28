import { BadRequestException } from '@nestjs/common';

// The vocabulary of Writer Profiles and the checks every request goes through. Pure functions, no
// database: easy to test and shared by the public and the Owner-only code.

export const LITERARY_PERIODS = [
  'OLD_ENGLISH',
  'MIDDLE_ENGLISH',
  'RENAISSANCE',
  'SEVENTEENTH_CENTURY',
  'RESTORATION',
  'AUGUSTAN',
  'ROMANTIC',
  'VICTORIAN',
  'MODERN',
  'CONTEMPORARY',
] as const;
export type LiteraryPeriod = (typeof LITERARY_PERIODS)[number];

export const WRITER_CATEGORIES = [
  'POET',
  'DRAMATIST',
  'NOVELIST',
  'ESSAYIST',
  'SHORT_STORY_WRITER',
  'LITERARY_CRITIC',
] as const;
export type WriterCategory = (typeof WRITER_CATEGORIES)[number];

export const WORK_GENRES = [
  'TRAGEDY',
  'COMEDY',
  'HISTORY',
  'ROMANCE',
  'POETRY',
  'NOVEL',
  'SHORT_STORY',
  'ESSAY',
  'PLAY',
  'CRITICISM',
  'OTHER',
] as const;
export type WorkGenre = (typeof WORK_GENRES)[number];

export const DATE_CERTAINTIES = ['ESTABLISHED', 'APPROXIMATE', 'TRADITIONAL', 'DISPUTED'] as const;
export type DateCertainty = (typeof DATE_CERTAINTIES)[number];

export const EXAM_QUESTION_TYPES = ['SHORT', 'DESCRIPTIVE', 'ANALYTICAL'] as const;
export type ExamQuestionType = (typeof EXAM_QUESTION_TYPES)[number];

export const IMAGE_ROLES = [
  'PORTRAIT',
  'PLACE',
  'MANUSCRIPT',
  'EDITION',
  'OBJECT',
  'DOCUMENT',
  'MEMORIAL',
  'OTHER',
] as const;
export type WriterImageRole = (typeof IMAGE_ROLES)[number];

/** The 15 sections every profile has, in reading order (also a CHECK constraint in the database). */
export const WRITER_SECTION_KEYS = [
  'introduction',
  'early-life',
  'education',
  'personal-life',
  'historical-background',
  'literary-career',
  'major-works',
  'writing-style',
  'themes',
  'philosophy',
  'contributions',
  'influences',
  'critical-reception',
  'legacy',
  'exam-notes',
] as const;
export type WriterSectionKey = (typeof WRITER_SECTION_KEYS)[number];

/** The sections of one work's page, in reading order. */
export const WORK_SECTION_KEYS = [
  'introduction',
  'background',
  'summary',
  'characters',
  'themes',
  'style',
  'analysis',
  'significance',
  'related-materials',
] as const;
export type WorkSectionKey = (typeof WORK_SECTION_KEYS)[number];

export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

export const isPeriod = (value: unknown): value is LiteraryPeriod =>
  isOneOf(LITERARY_PERIODS, value);
export const isCategory = (value: unknown): value is WriterCategory =>
  isOneOf(WRITER_CATEGORIES, value);
export const isGenre = (value: unknown): value is WorkGenre => isOneOf(WORK_GENRES, value);
export const isWriterSectionKey = (value: unknown): value is WriterSectionKey =>
  isOneOf(WRITER_SECTION_KEYS, value);
export const isWorkSectionKey = (value: unknown): value is WorkSectionKey =>
  isOneOf(WORK_SECTION_KEYS, value);

/** "William Shakespeare" -> "william-shakespeare" (plain ASCII letters and digits). */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

/** The letter a writer is filed under in the A-Z directory. */
export function directoryLetter(sortName: string): string {
  const first = sortName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .charAt(0)
    .toUpperCase();
  return /[A-Z]/.test(first) ? first : '#';
}

// ---------------------------------------------------------------------------------------------
// Pictures: when may the public see one?
// ---------------------------------------------------------------------------------------------

export interface ImageRecord {
  caption: string;
  altText: string | null;
  sourceName: string | null;
  licence: string | null;
  licenceVerified: boolean;
}

const filled = (value: string | null | undefined) => (value ?? '').trim().length > 0;

/** What is still missing before a picture may be shown to visitors (empty list: ready). */
export function missingImageFields(image: ImageRecord): string[] {
  const missing: string[] = [];
  if (!filled(image.caption)) missing.push('caption');
  if (!filled(image.altText)) missing.push('alt text');
  if (!filled(image.sourceName)) missing.push('source');
  if (!filled(image.licence)) missing.push('licence');
  if (!image.licenceVerified) missing.push('licence check');
  return missing;
}

/** A picture is public only with a complete record AND a licence the Owner has verified. */
export function imageIsPublic(image: ImageRecord): boolean {
  return missingImageFields(image).length === 0;
}

// ---------------------------------------------------------------------------------------------
// Reading request bodies. Every field is checked; nothing is trusted.
// ---------------------------------------------------------------------------------------------

export type Body = Record<string, unknown>;

export function asBody(body: unknown): Body {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('Request body must be a JSON object');
  }
  return body as Body;
}

/** Fields only the server decides; a request that carries one is refused. */
const SERVER_FIELDS = [
  'id',
  'status',
  'publishedAt',
  'createdById',
  'updatedById',
  'createdAt',
  'updatedAt',
  'writerId',
  'workId',
];

export function refuseServerFields(body: Body): void {
  for (const field of SERVER_FIELDS) {
    if (field in body) throw new BadRequestException(`${field} cannot be set by a request`);
  }
}

interface TextRule {
  max: number;
  required?: boolean;
  /** May be left out, but never emptied (the database column cannot be empty). */
  notNull?: boolean;
}

/** `undefined`: not sent. A string is trimmed; an empty optional string becomes null. */
export function text(body: Body, field: string, rule: TextRule): string | null | undefined {
  if (!(field in body)) {
    if (rule.required) throw new BadRequestException(`${field} is required`);
    return undefined;
  }
  const value = body[field];
  if (value === null || (typeof value === 'string' && value.trim() === '')) {
    if (rule.required || rule.notNull) throw new BadRequestException(`${field} cannot be empty`);
    return null;
  }
  if (typeof value !== 'string') throw new BadRequestException(`${field} must be text`);
  const trimmed = value.trim();
  if ([...trimmed].length > rule.max) {
    throw new BadRequestException(`${field} is too long (at most ${rule.max} characters)`);
  }
  return trimmed;
}

export function integer(
  body: Body,
  field: string,
  { min, max, required }: { min: number; max: number; required?: boolean },
): number | null | undefined {
  if (!(field in body)) {
    if (required) throw new BadRequestException(`${field} is required`);
    return undefined;
  }
  const value = body[field];
  if (value === null) {
    if (required) throw new BadRequestException(`${field} cannot be empty`);
    return null;
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new BadRequestException(`${field} must be a whole number from ${min} to ${max}`);
  }
  return value;
}

export function flag(body: Body, field: string): boolean | undefined {
  if (!(field in body)) return undefined;
  if (typeof body[field] !== 'boolean')
    throw new BadRequestException(`${field} must be true or false`);
  return body[field] as boolean;
}

export function choice<T extends string>(
  body: Body,
  field: string,
  list: readonly T[],
  required = false,
): T | undefined {
  if (!(field in body)) {
    if (required) throw new BadRequestException(`${field} is required`);
    return undefined;
  }
  const value = body[field];
  if (!isOneOf(list, value)) {
    throw new BadRequestException(`${field} must be one of: ${list.join(', ')}`);
  }
  return value;
}

/** A list of allowed values with no repeats; at most `list.length` long. */
export function choices<T extends string>(
  body: Body,
  field: string,
  list: readonly T[],
): T[] | undefined {
  if (!(field in body)) return undefined;
  const value = body[field];
  if (!Array.isArray(value)) throw new BadRequestException(`${field} must be a list`);
  const out: T[] = [];
  for (const entry of value) {
    if (!isOneOf(list, entry)) {
      throw new BadRequestException(`${field} may only contain: ${list.join(', ')}`);
    }
    if (!out.includes(entry)) out.push(entry);
  }
  return out;
}

/** A web address: http(s) only. */
export function webAddress(body: Body, field: string): string | null | undefined {
  const value = text(body, field, { max: 500 });
  if (value === undefined || value === null) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('scheme');
  } catch {
    throw new BadRequestException(`${field} must be a web address (https://...)`);
  }
  return value;
}

/** Drops the `undefined` entries, so only what was sent is written. */
export function defined<T extends Record<string, unknown>>(fields: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(fields).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}
