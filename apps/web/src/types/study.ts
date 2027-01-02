import type { SupportedLanguage } from '@ehp/shared-types';

export type StudyKind =
  | 'ORIGINAL_TEXT'
  | 'BANGLA_EXPLANATION'
  | 'SUMMARY'
  | 'CRITICAL_ANALYSIS'
  | 'QUOTATION'
  | 'QUESTION_ANSWER'
  | 'VOCABULARY'
  | 'CENTRAL_IDEA'
  /** A section written in the Content Studio: one formatted text, English and Bangla. */
  | 'NOTES';

/** One published version of a study unit in one language (from the API's `languages` block). */
export interface LanguageVersion {
  text: string | null;
  /** Formatted text, already cleaned by the server; absent for plain units. */
  html?: string | null;
  note: string | null;
  /** An example sentence (vocabulary). */
  example?: string | null;
  version: number;
  publishedAt: string | null;
}

/** The three kinds of exam question, shown as three groups. */
export type QuestionType = 'BRIEF' | 'SHORT' | 'BROAD';
export const QUESTION_TYPES: QuestionType[] = ['BRIEF', 'SHORT', 'BROAD'];

export interface StudyItem {
  id: string;
  kind: StudyKind;
  sequence: number;
  /** For a question: brief, short or broad; null/absent = not sorted yet. */
  questionType?: QuestionType | null;
  /** Flat fields kept for older callers; the `languages` block is the source of truth. */
  textEn: string | null;
  textBn: string | null;
  noteEn: string | null;
  noteBn: string | null;
  /** Both published languages of this unit, each null when that language is not published. */
  languages?: { en: LanguageVersion | null; bn: LanguageVersion | null };
  supportsItemId?: string | null;
}

export interface SectionSummary {
  id: string;
  bookId: string;
  sequence: number;
  titleEn: string;
  titleBn: string | null;
  subtitleEn: string | null;
  subtitleBn: string | null;
  isSample: boolean;
  /** The book-wide holder of all its questions and answers (not a reading section). */
  isQuestionBank?: boolean;
  availableKinds: StudyKind[];
}

export interface SectionDetail extends Omit<SectionSummary, 'availableKinds'> {
  items: StudyItem[];
  previousSectionId: string | null;
  contentUpdatedAt?: string;
  nextSectionId: string | null;
}

export interface ResourceSection {
  id: string;
  sequence: number;
  titleEn: string;
  titleBn: string | null;
  isSample: boolean;
  isQuestionBank?: boolean;
  items: StudyItem[];
}

export interface StudyNote {
  sectionId: string;
  body: string;
  updatedAt: string;
}

export interface MyStudy {
  completedSectionIds: string[];
  lastSectionId: string | null;
  bookmarkedSectionIds: string[];
  notes: StudyNote[];
}

/** The eight study resources, in the order of the study-centre grid, with their soft colours. */
export const RESOURCES: readonly {
  kind: StudyKind | 'NOTES';
  slug: string;
  background: string;
  accent: string;
}[] = [
  { kind: 'ORIGINAL_TEXT', slug: 'original', background: '#E7F0FF', accent: '#2f5597' },
  { kind: 'BANGLA_EXPLANATION', slug: 'bangla', background: '#F0EAFE', accent: '#5a3fa6' },
  { kind: 'SUMMARY', slug: 'summary', background: '#E5F5EA', accent: '#1d7342' },
  { kind: 'CRITICAL_ANALYSIS', slug: 'analysis', background: '#FFF0E3', accent: '#a64f17' },
  { kind: 'QUOTATION', slug: 'quotations', background: '#FCEAF0', accent: '#a82a56' },
  { kind: 'QUESTION_ANSWER', slug: 'qa', background: '#E4F5F4', accent: '#14706c' },
  { kind: 'VOCABULARY', slug: 'vocabulary', background: '#FFF7DF', accent: '#7f6200' },
  { kind: 'NOTES', slug: 'notes', background: '#ECEFF3', accent: '#424d5e' },
];

export function resourceBySlug(slug: string | null) {
  return RESOURCES.find((resource) => resource.slug === slug) ?? null;
}

export function resourceByKind(kind: StudyKind | 'NOTES') {
  return RESOURCES.find((resource) => resource.kind === kind);
}

export const CENTRAL_IDEA_COLOUR = { background: '#E9F1FA', accent: '#1f3864' };

/** Bangla text when the language is Bangla and it exists; otherwise English (and the reverse). */
export function pickText(
  english: string | null,
  bangla: string | null,
  language: SupportedLanguage,
): string | null {
  const preferred = language === 'bn' ? bangla : english;
  return preferred ?? (language === 'bn' ? english : bangla);
}

/**
 * The published version of a unit in one language, or null when that language is not published
 * (or has no text at all). Falls back to the flat fields when the API did not send `languages`.
 */
export function versionOf(item: StudyItem, language: SupportedLanguage): LanguageVersion | null {
  const sent = item.languages?.[language];
  if (item.languages) return sent && (sent.text || sent.note) ? sent : null;
  const text = language === 'bn' ? item.textBn : item.textEn;
  const note = language === 'bn' ? item.noteBn : item.noteEn;
  return text || note ? { text, note, version: 0, publishedAt: null } : null;
}

/** Where the signed-in student left off, across all books (`GET /me/study/continue`). */
export interface ContinueReading {
  bookId: string;
  bookTitleEn: string;
  bookTitleBn: string | null;
  sectionId: string;
  sectionTitleEn: string;
  sectionTitleBn: string | null;
  completedSections: number;
  totalSections: number;
  allDone: boolean;
}

/** The word of the day: one published vocabulary entry, the same for everybody all day. */
export interface WordOfTheDay {
  itemId: string;
  word: string;
  meaningBn: string | null;
  noteEn: string | null;
  exampleEn?: string | null;
  bookId: string;
  bookTitleEn: string;
  bookTitleBn: string | null;
  sectionId: string;
  sectionTitleEn: string;
  sectionTitleBn: string | null;
}
