import type { Lang } from '../types/admin';
import type {
  CatalogCourse,
  CatalogSyllabus,
  StudioCatalog,
  StudioLevel,
  StudioSection,
} from '../types/studio';

export const LEVEL_LABELS: Record<StudioLevel, string> = {
  HONOURS: 'Honours',
  MASTERS: 'Masters',
};

/** How long after the last keystroke a section is saved by itself. */
export const AUTOSAVE_DELAY_MS = 1500;
/** How long to wait before trying again after a save failed for lack of a connection. */
export const RETRY_DELAY_MS = 5000;

export interface Option {
  value: string;
  label: string;
}

const inOrder = (levels: readonly StudioLevel[]) =>
  (['HONOURS', 'MASTERS'] as const).filter((level) => levels.includes(level));

/** The levels that have at least one syllabus. */
export function levelsIn(catalog: StudioCatalog): StudioLevel[] {
  return inOrder(catalog.syllabuses.map((syllabus) => syllabus.level));
}

export function universitiesFor(catalog: StudioCatalog, level: StudioLevel): Option[] {
  const seen = new Map<string, string>();
  for (const syllabus of catalog.syllabuses) {
    if (syllabus.level === level) seen.set(syllabus.university.id, syllabus.university.nameEn);
  }
  return [...seen].map(([value, label]) => ({ value, label })).sort(byLabel);
}

/** The academic years the university offers at this level, in their natural order. */
export function yearsFor(
  catalog: StudioCatalog,
  level: StudioLevel,
  universityId: string,
): Option[] {
  const seen = new Map<string, { label: string; sequence: number }>();
  for (const syllabus of catalog.syllabuses) {
    if (syllabus.level === level && syllabus.university.id === universityId) {
      seen.set(syllabus.year.id, { label: syllabus.year.nameEn, sequence: syllabus.year.sequence });
    }
  }
  return [...seen]
    .sort((a, b) => a[1].sequence - b[1].sequence)
    .map(([value, year]) => ({ value, label: year.label }));
}

/** The syllabus versions for one year: normally one, but a year can have several sessions. */
export function versionsFor(
  catalog: StudioCatalog,
  level: StudioLevel,
  universityId: string,
  yearId: string,
): CatalogSyllabus[] {
  return catalog.syllabuses
    .filter(
      (syllabus) =>
        syllabus.level === level &&
        syllabus.university.id === universityId &&
        syllabus.year.id === yearId,
    )
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));
}

export function versionLabel(syllabus: CatalogSyllabus): string {
  return `${syllabus.session.label} · ${syllabus.versionLabel}${syllabus.isCurrent ? '' : ' (not current)'}`;
}

export function subjectLabel(course: CatalogCourse): string {
  return `${course.code} · ${course.titleEn}`;
}

/** Where a book sits in the catalog, so a link to one book can fill in all the selectors. */
export function locateBook(
  catalog: StudioCatalog,
  bookId: string,
): {
  level: StudioLevel;
  universityId: string;
  yearId: string;
  syllabusId: string;
  courseId: string;
} | null {
  for (const syllabus of catalog.syllabuses) {
    for (const course of syllabus.courses) {
      if (course.books.some((book) => book.id === bookId)) {
        return {
          level: syllabus.level,
          universityId: syllabus.university.id,
          yearId: syllabus.year.id,
          syllabusId: syllabus.id,
          courseId: course.id,
        };
      }
    }
  }
  return null;
}

const byLabel = (a: Option, b: Option) => a.label.localeCompare(b.label);

/** Moves one entry of a list to another place (a drag-and-drop or a move button). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) {
    return [...list];
  }
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** The text an editor starts from: the version being worked on, else the one students see. */
export function startingHtml(section: StudioSection, language: Lang): string {
  const { working, published } = section.languages[language];
  return working?.html ?? published?.html ?? '';
}

export type SectionState = 'empty' | 'draft' | 'changed' | 'live' | 'hidden';

/** One word for where a section stands, shown next to its name. */
export function sectionState(section: StudioSection): SectionState {
  const languages = [section.languages.en, section.languages.bn];
  const anyText = languages.some((language) => language.working || language.published);
  if (!anyText) return 'empty';
  const anyWorking = languages.some((language) => language.working);
  const anyPublished = languages.some((language) => language.published);
  if (!anyPublished) return 'draft';
  if (anyWorking) return 'changed';
  return section.publicationStatus === 'PUBLISHED' ? 'live' : 'hidden';
}

export const STATE_LABELS: Record<SectionState, string> = {
  empty: 'Empty',
  draft: 'Draft',
  changed: 'Unpublished changes',
  live: 'Published',
  hidden: 'Hidden from students',
};
