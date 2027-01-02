import type { Lang, PublicationStatus, RevisionStatus } from './admin';

/** Honours or Masters: the first choice in the Content Studio. */
export type StudioLevel = 'HONOURS' | 'MASTERS';

export interface CatalogBook {
  id: string;
  titleEn: string;
  publicationStatus: PublicationStatus;
}

export interface CatalogCourse {
  id: string;
  code: string;
  titleEn: string;
  publicationStatus: PublicationStatus;
  books: CatalogBook[];
}

/** One syllabus (a university's programme at one level and session) with its subjects. */
export interface CatalogSyllabus {
  id: string;
  versionLabel: string;
  isCurrent: boolean;
  level: StudioLevel;
  university: { id: string; nameEn: string };
  program: { id: string; nameEn: string };
  year: { id: string; code: string; sequence: number; nameEn: string; nameBn: string | null };
  session: { id: string; label: string };
  courses: CatalogCourse[];
}

export interface StudioCatalog {
  syllabuses: CatalogSyllabus[];
}

export interface StudioRevision {
  id: string;
  status: RevisionStatus;
  versionNumber: number;
  html: string | null;
  text: string | null;
  updatedAt: string;
  publishedAt: string | null;
}

/** The copy being worked on and the copy students see, for one language of one section. */
export interface StudioLanguage {
  working: StudioRevision | null;
  published: StudioRevision | null;
}

export interface StudioSection {
  id: string;
  sequence: number;
  titleEn: string;
  titleBn: string | null;
  publicationStatus: PublicationStatus;
  updatedAt: string;
  itemId: string | null;
  languages: Record<Lang, StudioLanguage>;
}

export interface StudioBook {
  id: string;
  titleEn: string;
  titleBn: string | null;
  publicationStatus: PublicationStatus;
  updatedAt: string;
  course: {
    id: string;
    code: string;
    titleEn: string;
    syllabusId: string;
    publicationStatus: PublicationStatus;
  };
  sections: StudioSection[];
}

export interface StudioSaved {
  cleared: boolean;
  revision: { id: string; status: RevisionStatus; updatedAt: string } | null;
}

export interface StudioPublished {
  revisionsPublished: number;
  sectionsShown: number;
  sectionsEmpty: number;
}
