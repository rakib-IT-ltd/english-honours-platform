import { BadRequestException } from '@nestjs/common';
import { richContent } from '../common/rich-text.js';
import {
  DATE_CERTAINTIES,
  EXAM_QUESTION_TYPES,
  IMAGE_ROLES,
  LITERARY_PERIODS,
  SLUG,
  WORK_GENRES,
  WRITER_CATEGORIES,
  WRITER_SECTION_KEYS,
  asBody,
  choice,
  choices,
  defined,
  flag,
  integer,
  isWriterSectionKey,
  refuseServerFields,
  slugify,
  text,
  webAddress,
  type Body,
} from './writer-rules.js';

// What an Owner may send for each kind of writer record. Each parser returns only the fields that
// were sent (for an update) or all required ones (for a create).

const YEAR = { min: -800, max: 2100 };
const ORDER = { min: 0, max: 100000 };

function slugFrom(body: Body, source: string | null | undefined, forCreate: boolean) {
  const given = text(body, 'slug', { max: 80 });
  if (given) {
    if (!SLUG.test(given)) {
      throw new BadRequestException('slug may only have lower-case letters, digits and hyphens');
    }
    return given;
  }
  if (forCreate && source) {
    const made = slugify(source);
    if (!made) throw new BadRequestException('A web address could not be made from the name');
    return made;
  }
  return undefined;
}

/** "William Shakespeare" -> "Shakespeare, William" (the Owner can always override it). */
export function defaultSortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name.trim();
  const last = parts[parts.length - 1] ?? '';
  return `${last}, ${parts.slice(0, -1).join(' ')}`;
}

export function parseWriter(raw: unknown, forCreate: boolean) {
  const body = asBody(raw);
  refuseServerFields(body);
  const name = text(body, 'name', { max: 120, required: forCreate, notNull: true });
  const fields = defined({
    name,
    slug: slugFrom(body, name, forCreate),
    fullName: text(body, 'fullName', { max: 200, notNull: true }) ?? (forCreate ? name : undefined),
    sortName:
      text(body, 'sortName', { max: 160, notNull: true }) ??
      (forCreate && name ? defaultSortName(name) : undefined),
    birthYear: integer(body, 'birthYear', YEAR),
    deathYear: integer(body, 'deathYear', YEAR),
    birthLabel: text(body, 'birthLabel', { max: 120 }),
    deathLabel: text(body, 'deathLabel', { max: 120 }),
    nationality: text(body, 'nationality', { max: 80, required: forCreate, notNull: true }),
    occupation: text(body, 'occupation', { max: 160, required: forCreate, notNull: true }),
    intro: text(body, 'intro', { max: 1200, required: forCreate, notNull: true }),
    periods: choices(body, 'periods', LITERARY_PERIODS) ?? (forCreate ? [] : undefined),
    categories: choices(body, 'categories', WRITER_CATEGORIES) ?? (forCreate ? [] : undefined),
    featured: flag(body, 'featured'),
  });
  if (
    typeof fields.birthYear === 'number' &&
    typeof fields.deathYear === 'number' &&
    fields.deathYear < fields.birthYear
  ) {
    throw new BadRequestException('deathYear cannot be before birthYear');
  }
  return fields;
}

export const MAX_SECTION_HTML = 200_000;

/** The body of "save this section": cleaned HTML plus its plain text. Empty content clears it. */
export function parseSectionBody(raw: unknown) {
  const body = asBody(raw);
  const html = body['html'];
  if (typeof html !== 'string') throw new BadRequestException('html must be text');
  if (html.length > MAX_SECTION_HTML) throw new BadRequestException('The section is too long');
  return richContent(html);
}

export function parseWriterSectionKey(value: string) {
  if (!isWriterSectionKey(value)) {
    throw new BadRequestException(`Unknown section. Sections: ${WRITER_SECTION_KEYS.join(', ')}`);
  }
  return value;
}

export function parseImage(raw: unknown, forCreate: boolean) {
  const body = asBody(raw);
  refuseServerFields(body);
  const imageId = forCreate ? text(body, 'imageId', { max: 80, required: true }) : undefined;
  if (!forCreate && 'imageId' in body) {
    throw new BadRequestException('The picture itself cannot be swapped; add a new one');
  }
  const sectionKey = 'sectionKey' in body ? text(body, 'sectionKey', { max: 40 }) : undefined;
  if (sectionKey && !isWriterSectionKey(sectionKey)) {
    throw new BadRequestException('sectionKey is not one of the 15 profile sections');
  }
  const fields = defined({
    imageId,
    role: choice(body, 'role', IMAGE_ROLES, forCreate),
    sectionKey,
    inGallery: flag(body, 'inGallery'),
    isPrimary: flag(body, 'isPrimary'),
    sequence: integer(body, 'sequence', ORDER),
    caption: text(body, 'caption', { max: 300, required: forCreate, notNull: true }),
    explanation: text(body, 'explanation', { max: 1000 }),
    connection: text(body, 'connection', { max: 600 }),
    altText: text(body, 'altText', { max: 300 }),
    sourceName: text(body, 'sourceName', { max: 200 }),
    sourceUrl: webAddress(body, 'sourceUrl'),
    creator: text(body, 'creator', { max: 200 }),
    licence: text(body, 'licence', { max: 200 }),
    licenceUrl: webAddress(body, 'licenceUrl'),
    licenceVerified: flag(body, 'licenceVerified'),
  });
  if (fields.isPrimary === true && fields.role !== undefined && fields.role !== 'PORTRAIT') {
    throw new BadRequestException('Only a portrait can be the main picture');
  }
  return fields;
}

export function parseWork(raw: unknown, forCreate: boolean) {
  const body = asBody(raw);
  refuseServerFields(body);
  const title = text(body, 'title', { max: 200, required: forCreate, notNull: true });
  return defined({
    title,
    slug: slugFrom(body, title, forCreate),
    genre: choice(body, 'genre', WORK_GENRES, forCreate),
    publicationInfo: text(body, 'publicationInfo', { max: 300 }),
    yearSort: integer(body, 'yearSort', YEAR),
    certainty: choice(body, 'certainty', DATE_CERTAINTIES),
    summary: text(body, 'summary', { max: 1500 }),
    bookId: text(body, 'bookId', { max: 80 }),
    sequence: integer(body, 'sequence', ORDER),
  });
}

export function parseTimelineEvent(raw: unknown, forCreate: boolean) {
  const body = asBody(raw);
  refuseServerFields(body);
  return defined({
    yearLabel: text(body, 'yearLabel', { max: 60, required: forCreate, notNull: true }),
    sortYear: integer(body, 'sortYear', { ...YEAR, required: forCreate }),
    text: text(body, 'text', { max: 1000, required: forCreate, notNull: true }),
    certainty: choice(body, 'certainty', DATE_CERTAINTIES),
    sequence: integer(body, 'sequence', ORDER),
  });
}

export function parseReference(raw: unknown, forCreate: boolean) {
  const body = asBody(raw);
  refuseServerFields(body);
  return defined({
    citation: text(body, 'citation', { max: 800, required: forCreate, notNull: true }),
    url: webAddress(body, 'url'),
    sequence: integer(body, 'sequence', ORDER),
  });
}

export function parseExamQuestion(raw: unknown, forCreate: boolean) {
  const body = asBody(raw);
  refuseServerFields(body);
  const fields = defined({
    type: choice(body, 'type', EXAM_QUESTION_TYPES, forCreate),
    question: text(body, 'question', { max: 1000, required: forCreate, notNull: true }),
    answerNotes: text(body, 'answerNotes', { max: 4000 }),
    sourceVerified: flag(body, 'sourceVerified'),
    sourceNote: text(body, 'sourceNote', { max: 300 }),
    sequence: integer(body, 'sequence', ORDER),
  });
  return fields;
}
