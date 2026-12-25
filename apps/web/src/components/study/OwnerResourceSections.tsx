'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { AdminApiError, addSection, getStructureBook } from '../../lib/adminApi';
import { PUBLICATION_LABELS } from '../../lib/structureRules';
import { STUDY_TEXT } from '../../lib/studyText';
import type { ResourceSection, StudyKind } from '../../types/study';
import { useLanguage } from '../providers/AppProviders';
import { OwnerEditPanel } from './OwnerEditPanel';
import { StudyItems } from './StudyItems';

/**
 * One study resource of a book as the Owner sees it: a card for every section (drafts too), each with
 * its text and an Edit / Add text button that opens the editor right there, and an "Add section"
 * button. Students keep seeing only the published material (see ResourceView).
 */
export function OwnerResourceSections({
  bookId,
  kind,
  accent,
  published,
  onChanged,
}: {
  bookId: string;
  kind: StudyKind;
  accent?: string;
  /** What students see now, for the sections that are published. */
  published: ResourceSection[];
  /** Called after something was published, so the students' copy is asked for again. */
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const t = STUDY_TEXT[language];
  const { state, reload } = useAdminLoad(`owner-resource:${bookId}`, () =>
    getStructureBook(bookId),
  );
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state.status === 'loading' || state.status === 'idle') return <p role="status">Loading…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert" className="admin-error">
        {state.error.message}
      </p>
    );
  }
  const book = state.data;
  const readingSections = book.sections.filter((section) => !section.isQuestionBank);
  const hidden =
    book.publicationStatus !== 'PUBLISHED' || book.course.publicationStatus !== 'PUBLISHED';

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const next = readingSections.reduce((top, section) => Math.max(top, section.sequence), 0) + 1;
      const created = await addSection(book.id, { titleEn: `Section ${next}` });
      reload();
      setEditing(created.id);
    } catch (failure) {
      setError(failure instanceof AdminApiError ? failure.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="owner-sections" aria-label="Owner tools">
      {hidden ? (
        <p className="admin-note">
          Students cannot see this book yet (book: {PUBLICATION_LABELS[book.publicationStatus]},
          course: {PUBLICATION_LABELS[book.course.publicationStatus]}). Write the material here,
          then publish in{' '}
          <Link href={`/admin/structure/book?id=${encodeURIComponent(book.id)}`}>
            Books and sections
          </Link>
          .
        </p>
      ) : null}

      {readingSections.length === 0 ? (
        <p className="muted">No sections yet. Add the first section, then write its text.</p>
      ) : null}

      <div className="study-list">
        {readingSections.map((section) => {
          const items = published.find((entry) => entry.id === section.id)?.items ?? [];
          const open = editing === section.id;
          return (
            <article
              key={section.id}
              className="study-card"
              style={accent ? { borderTopColor: accent } : undefined}
            >
              <h3>
                <span className="study-num">{section.sequence}</span> {section.titleEn}
              </h3>
              <p className="admin-note">
                {PUBLICATION_LABELS[section.publicationStatus]} · {section.unitCount} part(s) in all
                resources
              </p>
              {open ? (
                <OwnerEditPanel
                  sectionId={section.id}
                  kind={kind}
                  onClose={() => setEditing(null)}
                  onPublished={() => {
                    setEditing(null);
                    reload();
                    onChanged();
                  }}
                />
              ) : (
                <>
                  {items.length > 0 ? (
                    <StudyItems kind={kind} items={items} language={language} />
                  ) : (
                    <p className="muted">{t.noMaterial}</p>
                  )}
                  <p>
                    <button
                      type="button"
                      className="study-secondary"
                      onClick={() => setEditing(section.id)}
                    >
                      {items.length > 0 ? 'Edit' : 'Add text'}
                    </button>
                  </p>
                </>
              )}
            </article>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}
      <p>
        <button type="button" className="study-primary" disabled={busy} onClick={() => void add()}>
          + Add section
        </button>
      </p>
      <p className="admin-note">
        A new section is a private draft called “Section N”. Rename, reorder or publish sections in{' '}
        <Link href={`/admin/structure/book?id=${encodeURIComponent(book.id)}`}>
          Books and sections
        </Link>
        .
      </p>
    </section>
  );
}
