'use client';

import { useState } from 'react';
import { hasScope, toggleScope } from '../../lib/scopeChoice';
import type { ScopeChoice, StaffOptions } from '../../types/admin';

/** Choose the courses (or single books) an editor may work on. */
export function ScopePicker({
  options,
  value,
  onChange,
  disabled,
}: {
  options: StaffOptions;
  value: ScopeChoice[];
  onChange: (next: ScopeChoice[]) => void;
  disabled?: boolean;
}) {
  const [filter, setFilter] = useState('');
  const needle = filter.trim().toLowerCase();
  const courses = options.courses.filter(
    (course) =>
      needle === '' ||
      course.code.toLowerCase().includes(needle) ||
      course.titleEn.toLowerCase().includes(needle) ||
      course.books.some((book) => book.titleEn.toLowerCase().includes(needle)),
  );
  return (
    <fieldset className="admin-scopes" disabled={disabled}>
      <legend>What may this person edit?</legend>
      <div className="admin-field">
        <label htmlFor="scope-filter">Find a course or book</label>
        <input
          id="scope-filter"
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>
      {courses.length === 0 ? <p className="admin-note">No match.</p> : null}
      {courses.map((course) => {
        const whole = hasScope(value, { courseId: course.id, bookId: null });
        const chosenBooks = course.books.filter((book) =>
          hasScope(value, { courseId: course.id, bookId: book.id }),
        );
        return (
          <details key={course.id} open={whole || chosenBooks.length > 0 || needle !== ''}>
            <summary>
              {course.code} — {course.titleEn}
              {whole ? <span className="admin-count">whole course</span> : null}
              {!whole && chosenBooks.length > 0 ? (
                <span className="admin-count">{chosenBooks.length} book(s)</span>
              ) : null}
            </summary>
            <label className="admin-check">
              <input
                type="checkbox"
                checked={whole}
                onChange={(event) =>
                  onChange(
                    toggleScope(value, { courseId: course.id, bookId: null }, event.target.checked),
                  )
                }
              />{' '}
              Whole course (all its books)
            </label>
            {!whole
              ? course.books.map((book) => (
                  <label key={book.id} className="admin-check">
                    <input
                      type="checkbox"
                      checked={hasScope(value, { courseId: course.id, bookId: book.id })}
                      onChange={(event) =>
                        onChange(
                          toggleScope(
                            value,
                            { courseId: course.id, bookId: book.id },
                            event.target.checked,
                          ),
                        )
                      }
                    />{' '}
                    {book.titleEn}
                  </label>
                ))
              : null}
          </details>
        );
      })}
    </fieldset>
  );
}
