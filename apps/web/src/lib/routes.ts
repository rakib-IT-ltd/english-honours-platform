export interface SyllabusSelection {
  universityId: string;
  programId: string;
  levelId: string;
}

/** Page 2: the syllabus and book list for a university + program + level. */
export function syllabusHref(selection: SyllabusSelection): string {
  const query = new URLSearchParams({
    university: selection.universityId,
    program: selection.programId,
    level: selection.levelId,
  });
  return `/syllabus?${query.toString()}`;
}

/** Page 3: one book. `back` is the syllabus page it was opened from. */
export function bookHref(bookId: string, back?: string): string {
  const query = new URLSearchParams({ id: bookId });
  if (back) query.set('back', back);
  return `/book?${query.toString()}`;
}

/** Study centre of a book (sections, resources, progress). */
export function studyHref(bookId: string, back?: string): string {
  const query = new URLSearchParams({ book: bookId });
  if (back) query.set('back', back);
  return `/study?${query.toString()}`;
}

/** One study resource (e.g. vocabulary) across the sections of a book. */
export function studyResourceHref(bookId: string, slug: string): string {
  return `/study/resource?${new URLSearchParams({ book: bookId, kind: slug }).toString()}`;
}

/** Guided reading of one section, optionally on a given resource tab. */
export function studyReadHref(bookId: string, sectionId: string, view?: string): string {
  const query = new URLSearchParams({ book: bookId, section: sectionId });
  if (view) query.set('view', view);
  return `/study/read?${query.toString()}`;
}

/** The public "Suggest an improvement" form, optionally opened on a book (and section). */
export function suggestHref(bookId?: string, sectionId?: string): string {
  const query = new URLSearchParams();
  if (bookId) query.set('book', bookId);
  if (sectionId) query.set('section', sectionId);
  const text = query.toString();
  return text ? `/suggest?${text}` : '/suggest';
}

/** The admin editor for one part of a section in one language. */
export function editHref(sectionId: string, itemId: string, language: 'en' | 'bn'): string {
  const query = new URLSearchParams({ section: sectionId, item: itemId, lang: language });
  return `/admin/edit?${query.toString()}`;
}

/** The search page, optionally with a search already typed in. */
export function searchHref(query?: string): string {
  const text = (query ?? '').trim();
  return text ? `/search?${new URLSearchParams({ q: text }).toString()}` : '/search';
}

/** The writers library, optionally with filters (`q`, `period`, `category`, ...). */
export function writersHref(filters: Record<string, string> = {}): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  const text = query.toString();
  return text ? `/writers?${text}` : '/writers';
}

/** One writer's profile. */
export function writerHref(slug: string): string {
  return `/writers/profile?${new URLSearchParams({ slug }).toString()}`;
}

/** One work of a writer. */
export function writerWorkHref(writerSlug: string, workSlug: string): string {
  return `/writers/work?${new URLSearchParams({ writer: writerSlug, work: workSlug }).toString()}`;
}
