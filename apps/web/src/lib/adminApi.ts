import { buildApiUrl, getApiBaseUrl } from './api';
import { getIdToken } from './auth/authClient';
import type {
  AdminSection,
  Comparison,
  Dashboard,
  HistoryEntry,
  Lang,
  QueueEntry,
  BookDetails,
  PublicationStatus,
  Revision,
  RevisionDetail,
  SectionDetails,
  StructureBook,
  StructureTree,
  RevisionStatus,
  ScopeChoice,
  StaffMember,
  StaffOptions,
  Suggestion,
  SuggestionFilter,
  SuggestionFilterOptions,
  SuggestionPage,
  SuggestionStatus,
  WriterSuggestion,
  WriterSuggestionPage,
  Workspace,
} from '../types/admin';
import type { QuestionType, StudyKind } from '../types/study';
import type {
  StudioBook,
  StudioCatalog,
  StudioPublished,
  StudioSaved,
  StudioSection,
} from '../types/studio';
import type { WorkDetails, WriterDetails, WriterListEntry, WriterStatus } from '../types/writers';

/** A failed admin request: the HTTP status and the server's own explanation (when it gave one). */
export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

function explain(status: number, body: unknown): string {
  const message = (body as { message?: unknown } | null)?.message;
  const text = Array.isArray(message) ? message.join('; ') : message;
  if (typeof text === 'string' && text) return text;
  if (status === 401) return 'You are signed out. Sign in again.';
  if (status === 403) return 'You do not have permission to do this.';
  if (status === 404) return 'This was not found, or is not assigned to you.';
  if (status === 409) return 'This changed in the meantime. Reload and try again.';
  return `Request failed (${status})`;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const base = getApiBaseUrl();
  if (!base) throw new AdminApiError(0, 'The API is not connected');
  const token = await getIdToken();
  if (!token) throw new AdminApiError(401, 'You are signed out. Sign in again.');
  let response: Response;
  try {
    response = await fetch(buildApiUrl(base, path), {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new AdminApiError(0, 'Could not reach the server. Check your connection.');
  }
  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    // an empty or non-JSON body
  }
  if (!response.ok) throw new AdminApiError(response.status, explain(response.status, parsed));
  return parsed as T;
}

const enc = encodeURIComponent;

export const getWorkspace = () => call<Workspace>('GET', 'admin/workspace');

export const getSection = (sectionId: string) =>
  call<AdminSection>('GET', `admin/sections/${enc(sectionId)}`);

export const getHistory = (itemId: string, language: Lang) =>
  call<HistoryEntry[]>('GET', `admin/units/${enc(itemId)}/revisions/${language}/history`);

export const createUnit = (
  sectionId: string,
  body: {
    kind: StudyKind;
    language: Lang;
    text?: string | null;
    html?: string | null;
    note: string | null;
    example?: string | null;
    questionType?: QuestionType | null;
  },
) =>
  call<{ itemId: string; sequence: number; revision: Revision }>(
    'POST',
    `admin/sections/${enc(sectionId)}/units`,
    body,
  );

/** Saves the working draft. `expectedUpdatedAt` is the draft's updatedAt as loaded (null: no draft yet). */
export const saveDraft = (
  itemId: string,
  language: Lang,
  body: {
    text?: string | null;
    html?: string | null;
    note: string | null;
    example?: string | null;
    expectedUpdatedAt: string | null;
  },
) => call<Revision>('PUT', `admin/units/${enc(itemId)}/revisions/${language}`, body);

export type EditorAction = 'submit' | 'reopen' | 'discard';

export const act = (revisionId: string, action: EditorAction) =>
  call<Revision>('POST', `admin/revisions/${enc(revisionId)}/${action}`, {});

// ---------- Owner only (the server refuses everyone else) ----------

export const getDashboard = () => call<Dashboard>('GET', 'admin/dashboard');

export const getQueue = (statuses?: readonly RevisionStatus[]) =>
  call<QueueEntry[]>(
    'GET',
    `admin/reviews${statuses && statuses.length > 0 ? `?status=${statuses.join(',')}` : ''}`,
  );

export const getRevision = (revisionId: string) =>
  call<RevisionDetail>('GET', `admin/revisions/${enc(revisionId)}`);

/** `to` is "published", "previous" or the id of another version of the same part and language. */
export const compareRevision = (revisionId: string, to: string) =>
  call<Comparison>('GET', `admin/revisions/${enc(revisionId)}/compare?to=${enc(to)}`);

export type OwnerAction =
  'open' | 'approve' | 'reject' | 'publish' | 'approve-and-publish' | 'withdraw' | 'restore';

export const decide = (revisionId: string, action: OwnerAction, comment: string | null) =>
  call<Revision>('POST', `admin/revisions/${enc(revisionId)}/${action}`, {
    ...(comment ? { comment } : {}),
  });

export const setArchived = (itemId: string, archived: boolean, comment: string | null) =>
  call<unknown>('POST', `admin/units/${enc(itemId)}/${archived ? 'archive' : 'unarchive'}`, {
    ...(comment ? { comment } : {}),
  });

// ---------- the editorial team (Owner only) ----------

export const getStaff = () => call<StaffMember[]>('GET', 'admin/staff');

export const getStaffOptions = () => call<StaffOptions>('GET', 'admin/staff/options');

export const inviteEditor = (email: string, scopes: ScopeChoice[]) =>
  call<{ id: string; email: string; status: 'PENDING' }>('POST', 'admin/staff', { email, scopes });

export const changeScopes = (grantId: string, scopes: ScopeChoice[]) =>
  call<unknown>('PUT', `admin/staff/${enc(grantId)}/scopes`, { scopes });

export const staffAction = (grantId: string, action: 'revoke' | 'disable' | 'enable') =>
  call<unknown>('POST', `admin/staff/${enc(grantId)}/${action}`, {});

// ---------- structure: books and sections (Owner only) ----------

export const getStructure = () => call<StructureTree>('GET', 'admin/structure');

export const getStructureBook = (bookId: string) =>
  call<StructureBook>('GET', `admin/structure/books/${enc(bookId)}`);

export const addBook = (courseId: string, fields: Partial<BookDetails>) =>
  call<{ id: string }>('POST', `admin/structure/courses/${enc(courseId)}/books`, fields);

export const changeBook = (
  bookId: string,
  fields: Partial<BookDetails>,
  expectedUpdatedAt: string,
) =>
  call<{ updatedAt: string }>('PATCH', `admin/structure/books/${enc(bookId)}`, {
    ...fields,
    expectedUpdatedAt,
  });

export const setBookStatus = (bookId: string, status: PublicationStatus) =>
  call<unknown>('POST', `admin/structure/books/${enc(bookId)}/status`, { status });

export const addSection = (bookId: string, fields: Partial<SectionDetails>) =>
  call<{ id: string }>('POST', `admin/structure/books/${enc(bookId)}/sections`, fields);

export const changeSection = (
  sectionId: string,
  fields: Partial<SectionDetails>,
  expectedUpdatedAt: string,
) =>
  call<unknown>('PATCH', `admin/structure/sections/${enc(sectionId)}`, {
    ...fields,
    expectedUpdatedAt,
  });

export const setSectionStatus = (sectionId: string, status: PublicationStatus) =>
  call<unknown>('POST', `admin/structure/sections/${enc(sectionId)}/status`, { status });

export const moveSection = (sectionId: string, direction: 'up' | 'down') =>
  call<unknown>('POST', `admin/structure/sections/${enc(sectionId)}/move`, { direction });

// ---------- reader suggestions (Owner only) ----------

export const getSuggestions = (filter: SuggestionFilter) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filter)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  const text = query.toString();
  return call<SuggestionPage>('GET', `admin/suggestions${text ? `?${text}` : ''}`);
};

export const getSuggestionFilters = () =>
  call<SuggestionFilterOptions>('GET', 'admin/suggestions/filters');

/** Records the Owner's decision. It never edits study material. */
export const decideSuggestion = (
  id: string,
  status: SuggestionStatus,
  reviewNote?: string | null,
) =>
  call<Suggestion>('PATCH', `admin/suggestions/${enc(id)}`, {
    status,
    ...(reviewNote === undefined ? {} : { reviewNote }),
  });

// ---------- reader suggestions about writer profiles (Owner only) ----------

export const getWriterSuggestions = (status: SuggestionStatus | undefined, page: number) => {
  const query = new URLSearchParams();
  if (status) query.set('status', status);
  if (page > 1) query.set('page', String(page));
  const text = query.toString();
  return call<WriterSuggestionPage>('GET', `admin/writer-suggestions${text ? `?${text}` : ''}`);
};

/** Records the Owner's decision. It never edits a profile. */
export const decideWriterSuggestion = (
  id: string,
  status: SuggestionStatus,
  reviewNote?: string | null,
) =>
  call<WriterSuggestion>('PATCH', `admin/writer-suggestions/${enc(id)}`, {
    status,
    ...(reviewNote === undefined ? {} : { reviewNote }),
  });

/** Owner only: sort a question as brief, short or broad (null = not sorted). */
export const setQuestionType = (itemId: string, questionType: QuestionType | null) =>
  call<{ itemId: string; questionType: QuestionType | null }>(
    'POST',
    `admin/units/${enc(itemId)}/question-type`,
    { questionType },
  );

/** Uploads one picture (the bytes are the body). Owner only. Returns its path, `/study-images/<id>`. */
export async function uploadImage(image: Blob): Promise<{ id: string; path: string }> {
  const base = getApiBaseUrl();
  if (!base) throw new AdminApiError(0, 'The API is not connected');
  const token = await getIdToken();
  if (!token) throw new AdminApiError(401, 'You are signed out. Sign in again.');
  let response: Response;
  try {
    response = await fetch(buildApiUrl(base, 'admin/images'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': image.type },
      body: image,
    });
  } catch {
    throw new AdminApiError(0, 'Could not reach the server. Check your connection.');
  }
  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    // an empty or non-JSON body
  }
  if (!response.ok) {
    const owner = response.status === 403 ? 'Only the Owner can add pictures.' : null;
    throw new AdminApiError(response.status, owner ?? explain(response.status, parsed));
  }
  return parsed as { id: string; path: string };
}

// --- Writer Profiles (Owner only) ---------------------------------------------------------------

const writers = 'admin/writers';
type Fields = Record<string, unknown>;

export const listWriters = () => call<WriterListEntry[]>('GET', writers);
export const getWriter = (id: string) => call<WriterDetails>('GET', `${writers}/${enc(id)}`);
export const createWriter = (fields: Fields) =>
  call<{ id: string; slug: string }>('POST', writers, fields);
export const changeWriter = (id: string, fields: Fields) =>
  call<{ id: string }>('PATCH', `${writers}/${enc(id)}`, fields);
export const deleteWriter = (id: string) => call<void>('DELETE', `${writers}/${enc(id)}`);
export const setWriterStatus = (id: string, publish: boolean) =>
  call<{ id: string; status: WriterStatus }>(
    'POST',
    `${writers}/${enc(id)}/${publish ? 'publish' : 'unpublish'}`,
  );
export const saveWriterSection = (id: string, key: string, html: string) =>
  call<{ key: string }>('PUT', `${writers}/${enc(id)}/sections/${enc(key)}`, { html });

export const addWriterImage = (id: string, fields: Fields) =>
  call<{ id: string }>('POST', `${writers}/${enc(id)}/images`, fields);
export const changeWriterImage = (rowId: string, fields: Fields) =>
  call<{ id: string }>('PATCH', `${writers}/images/${enc(rowId)}`, fields);
export const deleteWriterImage = (rowId: string) =>
  call<void>('DELETE', `${writers}/images/${enc(rowId)}`);

export const addWriterWork = (id: string, fields: Fields) =>
  call<{ id: string; slug: string }>('POST', `${writers}/${enc(id)}/works`, fields);
export const getWriterWork = (workId: string) =>
  call<
    Omit<WorkDetails, 'sections'> & {
      sections: { key: string; html: string | null }[];
      writerName: string;
    }
  >('GET', `${writers}/works/${enc(workId)}`);
export const changeWriterWork = (workId: string, fields: Fields) =>
  call<{ id: string }>('PATCH', `${writers}/works/${enc(workId)}`, fields);
export const deleteWriterWork = (workId: string) =>
  call<void>('DELETE', `${writers}/works/${enc(workId)}`);
export const setWriterWorkStatus = (workId: string, publish: boolean) =>
  call<{ id: string; status: WriterStatus }>(
    'POST',
    `${writers}/works/${enc(workId)}/${publish ? 'publish' : 'unpublish'}`,
  );
export const saveWriterWorkSection = (workId: string, key: string, html: string) =>
  call<{ key: string }>('PUT', `${writers}/works/${enc(workId)}/sections/${enc(key)}`, { html });

/** The three small lists of a profile share one shape of calls. */
export type WriterListKind = 'timeline' | 'references' | 'questions';
export const addWriterItem = (id: string, kind: WriterListKind, fields: Fields) =>
  call<{ id: string }>('POST', `${writers}/${enc(id)}/${kind}`, fields);
const itemPath = { timeline: 'timeline', references: 'references', questions: 'questions' };
export const changeWriterItem = (kind: WriterListKind, itemId: string, fields: Fields) =>
  call<{ id: string }>('PATCH', `${writers}/${itemPath[kind]}/${enc(itemId)}`, fields);
export const deleteWriterItem = (kind: WriterListKind, itemId: string) =>
  call<void>('DELETE', `${writers}/${itemPath[kind]}/${enc(itemId)}`);

// ---------- the Content Studio (Owner only) ----------

const studio = 'admin/studio';

export const getStudioCatalog = () => call<StudioCatalog>('GET', `${studio}/catalog`);

export const getStudioBook = (bookId: string) =>
  call<StudioBook>('GET', `${studio}/books/${enc(bookId)}`);

export const addStudioSection = (
  bookId: string,
  fields: { titleEn: string; titleBn?: string | null },
) =>
  call<Omit<StudioSection, 'languages'>>('POST', `${studio}/books/${enc(bookId)}/sections`, fields);

export const renameStudioSection = (
  sectionId: string,
  fields: { titleEn?: string; titleBn?: string | null },
  expectedUpdatedAt: string,
) =>
  call<{ id: string; updatedAt: string }>('PATCH', `${studio}/sections/${enc(sectionId)}`, {
    ...fields,
    expectedUpdatedAt,
  });

export const reorderStudioSections = (bookId: string, sectionIds: string[]) =>
  call<{ sections: { id: string; sequence: number; updatedAt: string }[] }>(
    'POST',
    `${studio}/books/${enc(bookId)}/order`,
    { sectionIds },
  );

export const deleteStudioSection = (sectionId: string) =>
  call<{ id: string }>('POST', `${studio}/sections/${enc(sectionId)}/delete`, { confirm: true });

export const saveStudioContent = (
  sectionId: string,
  language: Lang,
  html: string,
  expectedUpdatedAt: string | null,
) =>
  call<StudioSaved>('PUT', `${studio}/sections/${enc(sectionId)}/content/${language}`, {
    html,
    expectedUpdatedAt,
  });

export const publishStudio = (bookId: string) =>
  call<StudioPublished>('POST', `${studio}/books/${enc(bookId)}/publish`, {});

export const unpublishStudio = (bookId: string) =>
  call<{ sectionsHidden: number }>('POST', `${studio}/books/${enc(bookId)}/unpublish`, {});
