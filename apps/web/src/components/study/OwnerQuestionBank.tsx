'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { getStructureBook } from '../../lib/adminApi';
import { PUBLICATION_LABELS } from '../../lib/structureRules';
import { STUDY_TEXT } from '../../lib/studyText';
import type { ResourceSection } from '../../types/study';
import { useLanguage } from '../providers/AppProviders';
import { OwnerEditPanel } from './OwnerEditPanel';
import { StudyItems } from './StudyItems';

/**
 * Questions & Answers as the Owner sees them: one list for the whole book (not part by part), with
 * the questions in brief / short / broad groups and the buttons to add and sort them right here.
 */
export function OwnerQuestionBank({
  bookId,
  accent,
  published,
  onChanged,
}: {
  bookId: string;
  accent?: string;
  /** What students see now (all published questions of the book). */
  published: ResourceSection[];
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const t = STUDY_TEXT[language];
  const { state, reload } = useAdminLoad(`owner-resource:${bookId}`, () =>
    getStructureBook(bookId),
  );
  const [editing, setEditing] = useState(false);

  if (state.status === 'loading' || state.status === 'idle') return <p role="status">Loading…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert" className="admin-error">
        {state.error.message}
      </p>
    );
  }
  const book = state.data;
  const bank = book.sections.find((section) => section.isQuestionBank);
  const hidden =
    book.publicationStatus !== 'PUBLISHED' || book.course.publicationStatus !== 'PUBLISHED';
  const items = published.flatMap((section) => section.items);

  return (
    <section className="owner-sections" aria-label="Owner tools">
      {hidden ? (
        <p className="admin-note">
          Students cannot see this book yet (book: {PUBLICATION_LABELS[book.publicationStatus]},
          course: {PUBLICATION_LABELS[book.course.publicationStatus]}). Write the questions here,
          then publish in{' '}
          <Link href={`/admin/structure/book?id=${encodeURIComponent(book.id)}`}>
            Books and sections
          </Link>
          .
        </p>
      ) : null}
      {!bank ? (
        <p role="alert" className="admin-error">
          This book has no questions area yet. Reload the page; if it stays like this, tell me.
        </p>
      ) : (
        <article className="study-card" style={accent ? { borderTopColor: accent } : undefined}>
          <p className="admin-note">
            All the questions of this book are in one list. Choose each question’s type (brief,
            short or broad) when you add it; you can change it later.
          </p>
          {editing ? (
            <OwnerEditPanel
              sectionId={bank.id}
              kind="QUESTION_ANSWER"
              onClose={() => setEditing(false)}
              onPublished={() => {
                setEditing(false);
                reload();
                onChanged();
              }}
            />
          ) : (
            <>
              {items.length > 0 ? (
                <StudyItems kind="QUESTION_ANSWER" items={items} language={language} />
              ) : (
                <p className="muted">{t.noMaterial}</p>
              )}
              <p>
                <button type="button" className="study-primary" onClick={() => setEditing(true)}>
                  {items.length > 0 ? 'Add or edit questions' : 'Add the first question'}
                </button>
              </p>
            </>
          )}
        </article>
      )}
    </section>
  );
}
