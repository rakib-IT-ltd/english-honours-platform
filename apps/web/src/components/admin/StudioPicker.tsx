'use client';

import { useState } from 'react';
import { AdminApiError, addBook } from '../../lib/adminApi';
import {
  LEVEL_LABELS,
  levelsIn,
  subjectLabel,
  universitiesFor,
  versionLabel,
  versionsFor,
  yearsFor,
} from '../../lib/studioRules';
import type { StudioCatalog, StudioLevel } from '../../types/studio';

export interface Selection {
  level: StudioLevel | '';
  universityId: string;
  yearId: string;
  syllabusId: string;
  courseId: string;
  bookId: string;
}

export const NOTHING_SELECTED: Selection = {
  level: '',
  universityId: '',
  yearId: '',
  syllabusId: '',
  courseId: '',
  bookId: '',
};

/** Picks the only choice when there is just one, so the Owner does not have to click it. */
function only<T>(list: readonly T[], pick: (item: T) => string): string {
  return list.length === 1 ? pick(list[0] as T) : '';
}

/** Level → University → Year → Subject → Book. Each step stays locked until the one before it is chosen. */
export function StudioPicker({
  catalog,
  selection,
  onChange,
  onBookAdded,
  bookNames = {},
}: {
  catalog: StudioCatalog;
  selection: Selection;
  onChange: (next: Selection) => void;
  onBookAdded: () => void;
  /** New names of books renamed on this page, until the list is loaded again. */
  bookNames?: Record<string, string>;
}) {
  const { level, universityId, yearId, syllabusId, courseId, bookId } = selection;
  const universities = level ? universitiesFor(catalog, level) : [];
  const years = level && universityId ? yearsFor(catalog, level, universityId) : [];
  const versions =
    level && universityId && yearId ? versionsFor(catalog, level, universityId, yearId) : [];
  const syllabus = versions.find((item) => item.id === syllabusId);
  const courses = syllabus?.courses ?? [];
  const course = courses.find((item) => item.id === courseId);
  const books = course?.books ?? [];

  function pickLevel(value: string) {
    const next = { ...NOTHING_SELECTED, level: value as StudioLevel | '' };
    if (value) {
      const list = universitiesFor(catalog, value as StudioLevel);
      next.universityId = only(list, (item) => item.value);
    }
    onChange(deeper(next, catalog));
  }
  function pickUniversity(value: string) {
    onChange(deeper({ ...NOTHING_SELECTED, level, universityId: value }, catalog));
  }
  function pickYear(value: string) {
    onChange(deeper({ ...NOTHING_SELECTED, level, universityId, yearId: value }, catalog));
  }
  function pickVersion(value: string) {
    onChange({ ...NOTHING_SELECTED, level, universityId, yearId, syllabusId: value });
  }
  function pickSubject(value: string) {
    const list = syllabus?.courses.find((item) => item.id === value)?.books ?? [];
    onChange({ ...selection, courseId: value, bookId: only(list, (item) => item.id) });
  }

  return (
    <div className="studio-picker" role="group" aria-label="Choose what to write">
      <div className="admin-field">
        <label htmlFor="studio-level">1. Level</label>
        <select id="studio-level" value={level} onChange={(e) => pickLevel(e.target.value)}>
          <option value="">Choose a level…</option>
          {levelsIn(catalog).map((item) => (
            <option key={item} value={item}>
              {LEVEL_LABELS[item]}
            </option>
          ))}
        </select>
      </div>
      <div className="admin-field">
        <label htmlFor="studio-university">2. University</label>
        <select
          id="studio-university"
          value={universityId}
          disabled={!level}
          onChange={(e) => pickUniversity(e.target.value)}
        >
          <option value="">Choose a university…</option>
          {universities.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      <div className="admin-field">
        <label htmlFor="studio-year">3. Year</label>
        <select
          id="studio-year"
          value={yearId}
          disabled={!universityId}
          onChange={(e) => pickYear(e.target.value)}
        >
          <option value="">Choose a year…</option>
          {years.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      {versions.length > 1 ? (
        <div className="admin-field">
          <label htmlFor="studio-version">Syllabus version</label>
          <select
            id="studio-version"
            value={syllabusId}
            onChange={(e) => pickVersion(e.target.value)}
          >
            <option value="">Choose a version…</option>
            {versions.map((item) => (
              <option key={item.id} value={item.id}>
                {versionLabel(item)}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="admin-field">
        <label htmlFor="studio-subject">4. Subject</label>
        <select
          id="studio-subject"
          value={courseId}
          disabled={!syllabus}
          onChange={(e) => pickSubject(e.target.value)}
        >
          <option value="">Choose a subject…</option>
          {courses.map((item) => (
            <option key={item.id} value={item.id}>
              {subjectLabel(item)}
            </option>
          ))}
        </select>
      </div>
      <div className="admin-field">
        <label htmlFor="studio-book">5. Book</label>
        <select
          id="studio-book"
          value={bookId}
          disabled={!course}
          onChange={(e) => onChange({ ...selection, bookId: e.target.value })}
        >
          <option value="">
            {course && books.length === 0 ? 'No books yet' : 'Choose a book…'}
          </option>
          {books.map((item) => (
            <option key={item.id} value={item.id}>
              {bookNames[item.id] ?? item.titleEn}
            </option>
          ))}
        </select>
      </div>
      {course ? (
        <AddBook
          courseId={course.id}
          onAdded={(id) => {
            onChange({ ...selection, bookId: id });
            onBookAdded();
          }}
        />
      ) : null}
    </div>
  );
}

/** When a step has exactly one choice, take it, so the next step opens straight away. */
function deeper(selection: Selection, catalog: StudioCatalog): Selection {
  const next = { ...selection };
  if (!next.level || !next.universityId) return next;
  const years = yearsFor(catalog, next.level, next.universityId);
  if (!next.yearId) next.yearId = only(years, (item) => item.value);
  if (!next.yearId) return next;
  const versions = versionsFor(catalog, next.level, next.universityId, next.yearId);
  if (versions.length > 0) next.syllabusId = (versions[0] as (typeof versions)[number]).id;
  return next;
}

function AddBook({ courseId, onAdded }: { courseId: string; onAdded: (id: string) => void }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await addBook(courseId, { titleEn: title });
      setTitle('');
      onAdded(created.id);
    } catch (problem) {
      setError(problem instanceof AdminApiError ? problem.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="admin-add studio-add-book">
      <summary>Add a book to this subject</summary>
      <form onSubmit={(event) => void submit(event)}>
        <div className="admin-field">
          <label htmlFor="studio-new-book">English title of the book</label>
          <input
            id="studio-new-book"
            type="text"
            required
            value={title}
            disabled={busy}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        {error ? (
          <p role="alert" className="admin-error">
            {error}
          </p>
        ) : null}
        <button type="submit" className="admin-button" disabled={busy}>
          Add as a draft
        </button>
      </form>
    </details>
  );
}
