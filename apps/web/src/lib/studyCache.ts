import type { SectionDetail } from '../types/study';

// A small copy of the sections a student has read, kept on this device so they open at once and
// still open without a connection. Only PUBLISHED study text is ever stored here (nothing
// personal: notes, bookmarks and progress are never cached). The site always asks the server again,
// so the copy is only shown first, or when the server cannot be reached.

const SECTION_PREFIX = 'ehp.study.section.v1:';
const INDEX_KEY = 'ehp.study.index.v1';
/** The most sections kept; the least recently read are dropped first. */
export const MAX_SAVED_SECTIONS = 12;

interface SavedSection {
  savedAt: string;
  data: SectionDetail;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // blocked (private mode, policy)
  }
}

function readIndex(store: Storage): string[] {
  try {
    const parsed: unknown = JSON.parse(store.getItem(INDEX_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function writeIndex(store: Storage, ids: string[]): void {
  store.setItem(INDEX_KEY, JSON.stringify(ids));
}

/** The saved copy of a section, or null. A damaged copy is treated as missing. */
export function readSavedSection(sectionId: string): SectionDetail | null {
  const store = storage();
  if (!store) return null;
  try {
    const saved = JSON.parse(
      store.getItem(SECTION_PREFIX + sectionId) ?? 'null',
    ) as SavedSection | null;
    return saved && saved.data && saved.data.id === sectionId ? saved.data : null;
  } catch {
    return null;
  }
}

/** Saves (or refreshes) a section as the most recently read one. Never throws. */
export function saveSection(data: SectionDetail): void {
  const store = storage();
  if (!store) return;
  try {
    const entry: SavedSection = { savedAt: new Date().toISOString(), data };
    const order = [data.id, ...readIndex(store).filter((id) => id !== data.id)];
    const dropped = order.slice(MAX_SAVED_SECTIONS);
    store.setItem(SECTION_PREFIX + data.id, JSON.stringify(entry));
    for (const id of dropped) store.removeItem(SECTION_PREFIX + id);
    writeIndex(store, order.slice(0, MAX_SAVED_SECTIONS));
  } catch {
    // out of space or blocked: the site simply works online-only
  }
}

/** Removes saved sections, for example ones the server says are no longer published. */
export function forgetSections(sectionIds: string[]): void {
  const store = storage();
  if (!store || sectionIds.length === 0) return;
  try {
    const gone = new Set(sectionIds);
    for (const id of gone) store.removeItem(SECTION_PREFIX + id);
    writeIndex(
      store,
      readIndex(store).filter((id) => !gone.has(id)),
    );
  } catch {
    // nothing else to do
  }
}

/** Ids of the saved sections that belong to one book. */
export function savedSectionIdsOfBook(bookId: string): string[] {
  const store = storage();
  if (!store) return [];
  return readIndex(store).filter((id) => readSavedSection(id)?.bookId === bookId);
}
