import type { QuestionType, StudyKind } from './study';

export type Lang = 'en' | 'bn';

export type RevisionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'SUPERSEDED'
  | 'WITHDRAWN';

/** One version of one language of a study unit, as the admin API returns it. */
export interface Revision {
  id: string;
  itemId: string;
  language: Lang;
  versionNumber: number;
  status: RevisionStatus;
  text: string | null;
  html?: string | null;
  note: string | null;
  example?: string | null;
  origin: 'HUMAN' | 'IMPORT' | 'AI_DRAFT';
  authorId: string | null;
  lastEditedById: string | null;
  reviewComment: string | null;
  reviewerName: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RevisionEvent {
  id: string;
  action: string;
  fromStatus: RevisionStatus | null;
  toStatus: RevisionStatus | null;
  comment: string | null;
  actorName: string | null;
  createdAt: string;
}

export type HistoryEntry = Revision & { events: RevisionEvent[] };

export interface UnitLanguage {
  published: Revision | null;
  working: Revision | null;
}

export interface AdminUnit {
  id: string;
  kind: StudyKind;
  sequence: number;
  archivedAt: string | null;
  supportsItemId: string | null;
  questionType?: QuestionType | null;
  languages: Record<Lang, UnitLanguage>;
}

export interface AdminSection {
  id: string;
  bookId: string;
  sequence: number;
  titleEn: string;
  titleBn: string | null;
  publicationStatus: string;
  contentUpdatedAt: string | null;
  units: AdminUnit[];
}

export interface WorkspaceSection {
  id: string;
  sequence: number;
  titleEn: string;
  titleBn: string | null;
  publicationStatus: string;
  /** Versions in progress (draft, submitted, in review, approved, rejected). */
  waiting: number;
}

export interface WorkspaceBook {
  id: string;
  titleEn: string;
  titleBn: string | null;
  publicationStatus: string;
  sections: WorkspaceSection[];
}

export interface WorkspaceCourse {
  id: string;
  code: string;
  titleEn: string;
  books: WorkspaceBook[];
}

export interface Workspace {
  courses: WorkspaceCourse[];
}

/** One line of the Owner's review queue. */
export interface QueueEntry {
  id: string;
  itemId: string;
  language: Lang;
  versionNumber: number;
  status: RevisionStatus;
  origin: Revision['origin'];
  submittedAt: string | null;
  updatedAt: string;
  reviewComment: string | null;
  authorName: string | null;
  kind: StudyKind;
  sectionId: string;
  sectionTitle: string;
  bookId: string;
  bookTitle: string;
}

export type RevisionDetail = Revision & {
  kind: StudyKind;
  sectionId: string;
  events: RevisionEvent[];
};

export interface Comparison {
  from: Revision;
  /** The version being compared with, or null when there is none (for example nothing is live yet). */
  to: Revision | null;
}

export interface Dashboard {
  revisions: Record<RevisionStatus, number>;
  books: Record<string, number>;
  editors: number;
  recentActivity: (RevisionEvent & { entityType: string; entityId: string })[];
}

export type StaffStatus = 'PENDING' | 'ACTIVE' | 'DISABLED' | 'REVOKED';

export interface StaffScopeInfo {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  bookId: string | null;
  bookTitle: string | null;
}

export interface StaffMember {
  id: string;
  email: string;
  displayName: string | null;
  status: StaffStatus;
  createdAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  scopes: StaffScopeInfo[];
}

export interface ScopeChoice {
  courseId: string;
  bookId: string | null;
}

export interface StaffOptions {
  courses: {
    id: string;
    code: string;
    titleEn: string;
    books: { id: string; titleEn: string }[];
  }[];
}

export type PublicationStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'PUBLISHED';

export interface StructureTree {
  courses: {
    id: string;
    code: string;
    titleEn: string;
    publicationStatus: PublicationStatus;
    books: {
      id: string;
      titleEn: string;
      publicationStatus: PublicationStatus;
      sectionCount: number;
    }[];
  }[];
}

export interface BookDetails {
  titleEn: string;
  titleBn: string | null;
  author: string | null;
  publisher: string | null;
  edition: string | null;
  publicationYear: number | null;
  description: string | null;
  genre: string | null;
}

export interface StructureSection {
  id: string;
  sequence: number;
  titleEn: string;
  titleBn: string | null;
  subtitleEn: string | null;
  subtitleBn: string | null;
  publicationStatus: PublicationStatus;
  isSample: boolean;
  isQuestionBank?: boolean;
  updatedAt: string;
  unitCount: number;
}

export type StructureBook = BookDetails & {
  id: string;
  courseId: string;
  publicationStatus: PublicationStatus;
  updatedAt: string;
  course: { id: string; code: string; titleEn: string; publicationStatus: PublicationStatus };
  sections: StructureSection[];
};

export interface SectionDetails {
  titleEn: string;
  titleBn: string | null;
  subtitleEn: string | null;
  subtitleBn: string | null;
}

// ---------- reader suggestions (Owner only) ----------

export type SuggestionStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'IMPLEMENTED';

export interface Suggestion {
  id: string;
  message: string;
  contact: string | null;
  kind: string | null;
  status: SuggestionStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  level: { id: string; nameEn: string; nameBn: string | null };
  course: { id: string; code: string; titleEn: string; titleBn: string | null };
  book: { id: string; titleEn: string; titleBn: string | null };
  section: { id: string; sequence: number; titleEn: string; titleBn: string | null } | null;
}

export interface SuggestionPage {
  items: Suggestion[];
  total: number;
  pageSize: number;
  page: number;
  statusCounts: Record<SuggestionStatus, number>;
}

export interface SuggestionFilterOptions {
  levels: { id: string; nameEn: string; nameBn: string | null }[];
  courses: { id: string; levelId: string; code: string; titleEn: string; titleBn: string | null }[];
  books: { id: string; courseId: string; titleEn: string; titleBn: string | null }[];
  sections: {
    id: string;
    bookId: string;
    sequence: number;
    titleEn: string;
    titleBn: string | null;
  }[];
}

export interface SuggestionFilter {
  status?: SuggestionStatus;
  levelId?: string;
  courseId?: string;
  bookId?: string;
  sectionId?: string;
  page?: number;
}

/** A reader's suggestion about a writer profile (or one of its works). */
export interface WriterSuggestion {
  id: string;
  message: string;
  contact: string | null;
  sectionKey: string | null;
  status: SuggestionStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  writer: { id: string; slug: string; name: string };
  work: { id: string; slug: string; title: string } | null;
}

export interface WriterSuggestionPage {
  items: WriterSuggestion[];
  total: number;
  pageSize: number;
  page: number;
  statusCounts: Record<SuggestionStatus, number>;
}
