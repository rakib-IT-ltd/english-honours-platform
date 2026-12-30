import { sanitiseHtml } from '../common/rich-text.js';

// What a student may see of a study unit, and how it is shaped for the API.
//
// A unit's text lives in ContentRevision rows, one per language, and students only ever see the
// PUBLISHED row of each language. A unit with no published revision in any language is not shown.
// The flat fields (textEn, textBn, noteEn, noteBn) keep the shape the website already uses;
// `languages` carries the same text per language, with its version, for per-unit switching.

/** A unit is public only if it is not archived and has at least one PUBLISHED revision. */
export const PUBLIC_ITEM = {
  archivedAt: null,
  revisions: { some: { status: 'PUBLISHED' } },
} as const;

/** Prisma `select` for a public unit: only published revisions are ever loaded. */
export const PUBLIC_ITEM_SELECT = {
  id: true,
  sectionId: true,
  kind: true,
  sequence: true,
  supportsItemId: true,
  questionType: true,
  createdAt: true,
  updatedAt: true,
  revisions: {
    where: { status: 'PUBLISHED' },
    select: {
      language: true,
      text: true,
      html: true,
      note: true,
      example: true,
      versionNumber: true,
      publishedAt: true,
    },
  },
} as const;

export interface PublishedRevisionRow {
  language: string;
  text: string | null;
  /** Cleaned HTML of `text`, when it was written in the rich editor. */
  html?: string | null;
  note: string | null;
  example?: string | null;
  versionNumber: number;
  publishedAt: Date | null;
}

export interface PublicItemRow {
  id: string;
  sectionId: string;
  kind: string;
  sequence: number;
  supportsItemId: string | null;
  questionType?: string | null;
  createdAt: Date;
  updatedAt: Date;
  revisions: PublishedRevisionRow[];
}

export interface LanguageVersion {
  text: string | null;
  html: string | null;
  note: string | null;
  example: string | null;
  version: number;
  publishedAt: string | null;
}

function languageVersion(row: PublishedRevisionRow | undefined): LanguageVersion | null {
  return row
    ? {
        text: row.text,
        // cleaned again on the way out: nothing unsafe is ever served, whatever the database holds
        html: row.html ? sanitiseHtml(row.html) : null,
        note: row.note,
        example: row.example ?? null,
        version: row.versionNumber,
        publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      }
    : null;
}

/** The API shape of one public unit. */
export function shapePublicItem(item: PublicItemRow) {
  const { revisions, ...rest } = item;
  const en = revisions.find((r) => r.language === 'en');
  const bn = revisions.find((r) => r.language === 'bn');
  return {
    ...rest,
    questionType: rest.questionType ?? null,
    textEn: en?.text ?? null,
    noteEn: en?.note ?? null,
    exampleEn: en?.example ?? null,
    textBn: bn?.text ?? null,
    noteBn: bn?.note ?? null,
    htmlEn: en?.html ? sanitiseHtml(en.html) : null,
    htmlBn: bn?.html ? sanitiseHtml(bn.html) : null,
    languages: { en: languageVersion(en), bn: languageVersion(bn) },
  };
}
