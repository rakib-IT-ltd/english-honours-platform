'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import {
  AdminApiError,
  addStudioSection,
  changeBook,
  deleteStudioSection,
  getStudioBook,
  getStudioCatalog,
  publishStudio,
  renameStudioSection,
  reorderStudioSections,
  setBookStatus,
  unpublishStudio,
} from '../../lib/adminApi';
import { moveItem, startingHtml } from '../../lib/studioRules';
import type { Lang } from '../../types/admin';
import type { StudioBook, StudioCatalog, StudioSection } from '../../types/studio';
import { BackLink } from '../ui/BackLink';
import { OwnerOnly } from './OwnerOnly';
import { type EditorHandle, type SaveState } from './StudioEditor';
import { NOTHING_SELECTED, type Selection, StudioPicker } from './StudioPicker';
import { StudioPreview } from './StudioPreview';
import { StudioSectionCard } from './StudioSectionCard';
import { locateBook } from '../../lib/studioRules';

const messageOf = (problem: unknown) =>
  problem instanceof AdminApiError ? problem.message : 'Something went wrong';

/** The Content Studio: choose a book, write its sections, preview and publish, all on one page. */
export function StudioScreen() {
  return (
    <OwnerOnly title="Content Studio" message="Only the Owner can use the Content Studio.">
      <StudioBody />
    </OwnerOnly>
  );
}

function StudioBody() {
  const params = useSearchParams();
  const linkedBook = params.get('book') ?? '';
  const { state, reload } = useAdminLoad('studio-catalog', getStudioCatalog);
  return (
    <div className="studio">
      <BackLink href="/admin">Admin</BackLink>
      <h1>Content Studio</h1>
      <p className="admin-note">
        Choose the book, then write its sections below. Each section has an English and a Bangla
        text. Nothing reaches students until you press Publish.
      </p>
      {state.status === 'loading' || state.status === 'idle' ? <p>Loading…</p> : null}
      {state.status === 'error' ? (
        <p role="alert" className="admin-error">
          {state.error.message}{' '}
          <button type="button" className="admin-link-button" onClick={reload}>
            Try again
          </button>
        </p>
      ) : null}
      {state.status === 'ok' ? (
        <Chooser catalog={state.data} linkedBook={linkedBook} reload={reload} />
      ) : null}
    </div>
  );
}

function Chooser({
  catalog,
  linkedBook,
  reload,
}: {
  catalog: StudioCatalog;
  linkedBook: string;
  reload: () => void;
}) {
  const router = useRouter();
  // A link to one book (?book=…) starts with all five choices filled in.
  const [bookNames, setBookNames] = useState<Record<string, string>>({});
  const [selection, setSelection] = useState<Selection>(() => {
    const where = linkedBook ? locateBook(catalog, linkedBook) : null;
    return where ? { ...where, bookId: linkedBook } : NOTHING_SELECTED;
  });

  function change(next: Selection) {
    setSelection(next);
    router.replace(
      next.bookId ? `/admin/studio?book=${encodeURIComponent(next.bookId)}` : '/admin/studio',
    );
  }

  return (
    <>
      <StudioPicker
        catalog={catalog}
        selection={selection}
        onChange={change}
        onBookAdded={reload}
        bookNames={bookNames}
      />
      {selection.bookId ? (
        <Workspace
          key={selection.bookId}
          bookId={selection.bookId}
          onRenamed={(id, name) => setBookNames((current) => ({ ...current, [id]: name }))}
        />
      ) : null}
    </>
  );
}

function Workspace({
  bookId,
  onRenamed,
}: {
  bookId: string;
  onRenamed: (bookId: string, titleEn: string) => void;
}) {
  const { state, reload } = useAdminLoad(`studio-book-${bookId}`, () => getStudioBook(bookId));
  // Kept here, not in the writing view, because that view is rebuilt from fresh data after a publish.
  const [notice, setNotice] = useState<string | null>(null);
  if (state.status === 'loading' || state.status === 'idle') return <p>Loading the book…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert" className="admin-error">
        {state.error.message}
      </p>
    );
  }
  return (
    <Writing
      book={state.data}
      reload={reload}
      notice={notice}
      setNotice={setNotice}
      onRenamed={onRenamed}
    />
  );
}

/** What a section's editors are doing, for the small badge on its (possibly closed) heading. */
function activityOf(
  states: Record<string, SaveState>,
  sectionId: string,
): 'idle' | 'busy' | 'error' {
  const mine = Object.entries(states)
    .filter(([key]) => key.startsWith(`${sectionId}:`))
    .map(([, value]) => value);
  if (mine.includes('error')) return 'error';
  return mine.some((value) => value !== 'saved') ? 'busy' : 'idle';
}

function Writing({
  book,
  reload,
  notice,
  setNotice,
  onRenamed,
}: {
  book: StudioBook;
  reload: () => void;
  notice: string | null;
  setNotice: (message: string | null) => void;
  onRenamed: (bookId: string, titleEn: string) => void;
}) {
  const [sections, setSections] = useState<StudioSection[]>(book.sections);
  const [bookTitle, setBookTitle] = useState(book.titleEn);
  const [renaming, setRenaming] = useState({ en: book.titleEn, bn: book.titleBn ?? '' });
  const [bookStamp, setBookStamp] = useState(book.updatedAt);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [problem, setProblem] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'publish' | 'unpublish' | null>(null);
  const [working, setWorking] = useState(false);
  const [states, setStates] = useState<Record<string, SaveState>>({});
  const handles = useRef(new Map<string, EditorHandle>());
  const htmls = useRef(new Map<string, string>());
  const drag = useRef<number | null>(null);
  const sectionsRef = useRef(sections);
  useEffect(() => {
    sectionsRef.current = sections;
  }, [sections]);

  const busyEditors = Object.values(states).some((item) => item !== 'saved');
  const hasError = Object.values(states).includes('error');

  // Leaving the page while something is unsaved asks first.
  useEffect(() => {
    if (!busyEditors) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busyEditors]);

  const register = useCallback((key: string, handle: EditorHandle | null) => {
    if (handle) handles.current.set(key, handle);
    else handles.current.delete(key);
  }, []);
  const onState = useCallback((key: string, next: SaveState) => {
    setStates((current) => (current[key] === next ? current : { ...current, [key]: next }));
  }, []);
  const onHtml = useCallback((key: string, html: string) => {
    htmls.current.set(key, html);
  }, []);
  const onSaved = useCallback(() => {
    // The editor keeps its own save time; nothing else needs it.
  }, []);

  async function flushAll(): Promise<boolean> {
    const results = await Promise.all(
      [...handles.current.values()].map((handle) => handle.flush()),
    );
    return results.every(Boolean);
  }

  function htmlOf(section: StudioSection, language: Lang): string {
    return htmls.current.get(`${section.id}:${language}`) ?? startingHtml(section, language);
  }

  async function renameBook(event: React.FormEvent) {
    event.preventDefault();
    const en = renaming.en.trim();
    if (!en) {
      setProblem('The book needs an English name.');
      return;
    }
    const fields = { titleEn: en, titleBn: renaming.bn.trim() || null };
    setProblem(null);
    try {
      let saved;
      try {
        saved = await changeBook(book.id, fields, bookStamp);
      } catch (failure) {
        if (!(failure instanceof AdminApiError) || failure.status !== 409) throw failure;
        // Its save time moved on (a publish changes it): take the fresh one and try once more.
        const fresh = await getStudioBook(book.id);
        saved = await changeBook(book.id, fields, fresh.updatedAt);
      }
      setBookStamp(saved.updatedAt);
      setBookTitle(en);
      onRenamed(book.id, en);
      setNotice('The book name is saved.');
    } catch (failure) {
      setProblem(messageOf(failure));
    }
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const titleEn = newTitle.trim();
    if (!titleEn) return;
    setAdding(true);
    setProblem(null);
    try {
      const created = await addStudioSection(book.id, { titleEn });
      setSections((current) => [
        ...current,
        {
          ...created,
          languages: {
            en: { working: null, published: null },
            bn: { working: null, published: null },
          },
        },
      ]);
      setNewTitle('');
      setJustAdded(created.id);
    } catch (failure) {
      setProblem(messageOf(failure));
    } finally {
      setAdding(false);
    }
  }

  async function rename(id: string, fields: { titleEn: string; titleBn: string | null }) {
    const attempt = async (stamp: string) => renameStudioSection(id, fields, stamp);
    const current = sectionsRef.current.find((item) => item.id === id);
    if (!current) return null;
    try {
      let result;
      try {
        result = await attempt(current.updatedAt);
      } catch (failure) {
        if (!(failure instanceof AdminApiError) || failure.status !== 409) throw failure;
        // Its save time moved on (a publish or a reorder): take the fresh one and try once more.
        const fresh = await getStudioBook(book.id);
        const stamp = fresh.sections.find((item) => item.id === id)?.updatedAt;
        if (!stamp) throw failure;
        result = await attempt(stamp);
      }
      setSections((list) =>
        list.map((item) =>
          item.id === id ? { ...item, ...fields, updatedAt: result.updatedAt } : item,
        ),
      );
      return null;
    } catch (failure) {
      return messageOf(failure);
    }
  }

  async function move(from: number, to: number) {
    const before = sectionsRef.current;
    const next = moveItem(before, from, to);
    if (next === before || next.every((item, i) => item === before[i])) return;
    setSections(next);
    setProblem(null);
    try {
      const result = await reorderStudioSections(
        book.id,
        next.map((item) => item.id),
      );
      const stamps = new Map(result.sections.map((item) => [item.id, item]));
      setSections((list) =>
        list.map((item) => {
          const fresh = stamps.get(item.id);
          return fresh ? { ...item, sequence: fresh.sequence, updatedAt: fresh.updatedAt } : item;
        }),
      );
    } catch (failure) {
      setSections(before);
      setProblem(`The new order was not saved: ${messageOf(failure)}`);
    }
  }

  async function remove(id: string) {
    try {
      await deleteStudioSection(id);
      setSections((list) => list.filter((item) => item.id !== id));
      return null;
    } catch (failure) {
      return messageOf(failure);
    }
  }

  async function publish() {
    setWorking(true);
    setProblem(null);
    setNotice(null);
    try {
      if (!(await flushAll())) {
        setProblem('Some text could not be saved yet, so nothing was published. Fix that first.');
        return;
      }
      if (book.publicationStatus !== 'PUBLISHED') await setBookStatus(book.id, 'PUBLISHED');
      const done = await publishStudio(book.id);
      setNotice(
        `Published. ${done.sectionsShown} section(s) are now visible to students` +
          (done.sectionsEmpty > 0 ? `; ${done.sectionsEmpty} empty section(s) stay hidden.` : '.'),
      );
      setConfirm(null);
      reload();
    } catch (failure) {
      setProblem(messageOf(failure));
    } finally {
      setWorking(false);
    }
  }

  async function unpublish() {
    setWorking(true);
    setProblem(null);
    try {
      await unpublishStudio(book.id);
      setNotice('The sections are hidden from students. Your text is kept.');
      setConfirm(null);
      reload();
    } catch (failure) {
      setProblem(messageOf(failure));
    } finally {
      setWorking(false);
    }
  }

  async function saveNow() {
    setProblem(null);
    setNotice((await flushAll()) ? 'All changes are saved.' : null);
  }

  return (
    <section className="studio-workspace" aria-label={`Sections of ${book.titleEn}`}>
      <h2>
        {bookTitle} <small>({book.course.code})</small>
      </h2>
      <details className="admin-add">
        <summary>Rename this book</summary>
        <form onSubmit={(event) => void renameBook(event)}>
          <div className="admin-field">
            <label htmlFor="studio-book-en">Book name (English)</label>
            <input
              id="studio-book-en"
              type="text"
              value={renaming.en}
              onChange={(event) => setRenaming({ ...renaming, en: event.target.value })}
            />
          </div>
          <div className="admin-field">
            <label htmlFor="studio-book-bn">Book name (Bangla, optional)</label>
            <input
              id="studio-book-bn"
              type="text"
              lang="bn"
              value={renaming.bn}
              onChange={(event) => setRenaming({ ...renaming, bn: event.target.value })}
            />
          </div>
          <button type="submit" className="admin-button">
            Save book name
          </button>
        </form>
      </details>
      {book.course.publicationStatus !== 'PUBLISHED' ? (
        <p className="admin-note">
          The subject “{book.course.titleEn}” is not published yet. Publish it under Books and
          sections before publishing here.
        </p>
      ) : null}

      <div className="admin-actions studio-toolbar">
        <button
          type="button"
          className="admin-button"
          onClick={() => void saveNow()}
          disabled={!busyEditors}
        >
          Save draft
        </button>
        {mode === 'edit' ? (
          <button type="button" className="admin-button" onClick={() => setMode('preview')}>
            Preview
          </button>
        ) : (
          <button type="button" className="admin-button" onClick={() => setMode('edit')}>
            Back to editing
          </button>
        )}
        <button
          type="button"
          className="admin-primary"
          disabled={busyEditors || working || sections.length === 0}
          onClick={() => setConfirm('publish')}
        >
          Publish
        </button>
        <button type="button" className="admin-link-button" onClick={() => setConfirm('unpublish')}>
          Hide from students
        </button>
      </div>
      {busyEditors ? (
        <p className="admin-note" role="status">
          {hasError
            ? 'Some text is not saved yet. Fix the problem shown below; your text is still on the page.'
            : 'Saving your changes…'}
        </p>
      ) : null}

      {confirm === 'publish' ? (
        <div className="studio-confirm" role="alertdialog" aria-label="Confirm publish">
          <p>
            Publish “{bookTitle}”? Students will see every section that has text, in the order shown
            here.
            {book.publicationStatus !== 'PUBLISHED'
              ? ' The book itself is not visible yet, and it will be made visible too.'
              : ''}
          </p>
          <div className="admin-actions">
            <button
              type="button"
              className="admin-primary"
              disabled={working}
              onClick={() => void publish()}
            >
              Yes, publish
            </button>
            <button type="button" className="admin-button" onClick={() => setConfirm(null)}>
              Not yet
            </button>
          </div>
        </div>
      ) : null}
      {confirm === 'unpublish' ? (
        <div className="studio-confirm" role="alertdialog" aria-label="Confirm hide">
          <p>
            Hide these sections from students? Your text stays, and you can publish again any time.
          </p>
          <div className="admin-actions">
            <button
              type="button"
              className="admin-danger"
              disabled={working}
              onClick={() => void unpublish()}
            >
              Yes, hide them
            </button>
            <button type="button" className="admin-button" onClick={() => setConfirm(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {problem ? (
        <p role="alert" className="admin-error">
          {problem}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="admin-feedback">
          {notice}
        </p>
      ) : null}

      <div hidden={mode !== 'edit'}>
        {sections.length === 0 ? (
          <p>No sections yet. Add the first one below; you can name it anything.</p>
        ) : null}
        <ol className="studio-list">
          {sections.map((section, index) => (
            <StudioSectionCard
              key={section.id}
              section={section}
              index={index}
              count={sections.length}
              startOpen={section.id === justAdded}
              activity={activityOf(states, section.id)}
              onRename={(fields) => rename(section.id, fields)}
              onMove={(from, to) => void move(from, to)}
              onDelete={() => remove(section.id)}
              onDragStart={(from) => {
                drag.current = from;
              }}
              onDrop={(to) => {
                const from = drag.current;
                drag.current = null;
                if (from !== null) void move(from, to);
              }}
              register={register}
              onState={onState}
              onHtml={onHtml}
              onSaved={onSaved}
            />
          ))}
        </ol>
        <form className="studio-add" onSubmit={(event) => void add(event)}>
          <div className="admin-field">
            <label htmlFor="studio-new-section">Add a section</label>
            <input
              id="studio-new-section"
              type="text"
              value={newTitle}
              placeholder="For example: Summary"
              disabled={adding}
              onChange={(event) => setNewTitle(event.target.value)}
            />
          </div>
          <button type="submit" className="admin-button" disabled={adding || !newTitle.trim()}>
            Add section
          </button>
        </form>
      </div>

      {mode === 'preview' ? (
        <StudioPreview sections={sections} htmlOf={htmlOf} onBack={() => setMode('edit')} />
      ) : null}
    </section>
  );
}
