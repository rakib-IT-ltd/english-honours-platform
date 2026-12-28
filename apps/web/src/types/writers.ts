// What the Owner-only writer endpoints return (see docs/adr/0011-writer-profiles.md).

export type WriterStatus = 'DRAFT' | 'PUBLISHED';
export type DateCertainty = 'ESTABLISHED' | 'APPROXIMATE' | 'TRADITIONAL' | 'DISPUTED';
export type ExamQuestionType = 'SHORT' | 'DESCRIPTIVE' | 'ANALYTICAL';

export interface WriterListEntry {
  id: string;
  slug: string;
  name: string;
  nationality: string;
  status: WriterStatus;
  featured: boolean;
  publishedAt: string | null;
  updatedAt: string;
  workCount: number;
  imageCount: number;
  sectionCount: number;
}

export interface WriterSectionRow {
  key: string;
  html: string;
  text: string;
}

export interface WriterImageRow {
  id: string;
  imageId: string;
  path: string;
  role: string;
  sectionKey: string | null;
  inGallery: boolean;
  isPrimary: boolean;
  sequence: number;
  caption: string;
  explanation: string | null;
  connection: string | null;
  altText: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  creator: string | null;
  licence: string | null;
  licenceUrl: string | null;
  licenceVerified: boolean;
  /** Fields still empty that a picture needs before readers can see it. */
  missing: string[];
}

export interface WriterWorkRow {
  id: string;
  slug: string;
  title: string;
  genre: string;
  publicationInfo: string | null;
  yearSort: number | null;
  certainty: DateCertainty;
  summary: string | null;
  bookId: string | null;
  status: WriterStatus;
  sections: { key: string }[];
}

export interface WriterTimelineRow {
  id: string;
  yearLabel: string;
  sortYear: number;
  text: string;
  certainty: DateCertainty;
}

export interface WriterReferenceRow {
  id: string;
  citation: string;
  url: string | null;
}

export interface WriterQuestionRow {
  id: string;
  type: ExamQuestionType;
  question: string;
  answerNotes: string | null;
  sourceVerified: boolean;
  sourceNote: string | null;
}

export interface WriterDetails {
  id: string;
  slug: string;
  name: string;
  fullName: string;
  sortName: string;
  birthYear: number | null;
  deathYear: number | null;
  birthLabel: string | null;
  deathLabel: string | null;
  nationality: string;
  occupation: string;
  intro: string;
  periods: string[];
  categories: string[];
  featured: boolean;
  status: WriterStatus;
  publishedAt: string | null;
  sections: WriterSectionRow[];
  missingSections: string[];
  images: WriterImageRow[];
  works: WriterWorkRow[];
  timeline: WriterTimelineRow[];
  references: WriterReferenceRow[];
  examQuestions: WriterQuestionRow[];
}

export interface WorkDetails extends WriterWorkRow {
  writerId: string;
}
