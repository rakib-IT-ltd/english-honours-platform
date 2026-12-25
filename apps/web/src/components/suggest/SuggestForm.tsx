'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useApiItem } from '../../hooks/useApiItem';
import { useApiList } from '../../hooks/useApiList';
import { buildApiUrl, getApiBaseUrl } from '../../lib/api';
import { displayName } from '../../lib/i18n';
import { KIND_NAMES, SUGGEST_KINDS, SUGGEST_TEXT } from '../../lib/suggestText';
import {
  titleFor,
  type AcademicLevel,
  type AcademicProgram,
  type Book,
  type BookDetail,
  type Course,
  type SyllabusSummary,
  type University,
} from '../../types/academic';
import type { SectionSummary } from '../../types/study';
import { PageShell } from '../layout/PageShell';
import { useLanguage } from '../providers/AppProviders';

/** A drop-down of the options of one step, or nothing while there is nothing to choose from. */
function Choice(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { id: string; label: string }[];
  placeholder: string;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <div className="field">
      <label htmlFor={props.id}>{props.label}</label>
      <select
        id={props.id}
        value={props.value}
        disabled={props.disabled}
        required={props.required}
        onChange={(event) => props.onChange(event.target.value)}
      >
        <option value="">{props.placeholder}</option>
        {props.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * The public "Suggest an improvement" form: university, program, year, subject, book, then (optionally)
 * a section and a kind of study material, and the suggestion itself. It only ever sends a suggestion
 * to the Owner; it cannot change study material.
 */
export function SuggestForm() {
  const { language } = useLanguage();
  const t = SUGGEST_TEXT[language];
  const bn = language === 'bn';
  const params = useSearchParams();
  const presetBook = params.get('book') ?? '';
  const presetSection = params.get('section') ?? '';
  const base = getApiBaseUrl();

  const [chosenUniversity, setUniversityId] = useState('');
  const [chosenProgram, setProgramId] = useState('');
  const [chosenLevel, setLevelId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [bookId, setBookId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [kind, setKind] = useState('');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [trap, setTrap] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const universities = useApiList<University>(base ? buildApiUrl(base, 'universities') : null);
  // A step with only one choice is chosen for the reader.
  const onlyChoice = (state: { status: string; data?: { id: string }[] }): string =>
    state.status === 'ok' && state.data?.length === 1 ? state.data[0]!.id : '';
  const universityId = chosenUniversity || onlyChoice(universities);
  const programs = useApiList<AcademicProgram>(
    base && universityId ? buildApiUrl(base, 'academic-programs', { universityId }) : null,
  );
  const programId = chosenProgram || onlyChoice(programs);
  const levels = useApiList<AcademicLevel>(
    base && programId
      ? buildApiUrl(base, 'academic-levels', { academicProgramId: programId })
      : null,
  );
  const levelId = chosenLevel || onlyChoice(levels);
  const syllabuses = useApiList<SyllabusSummary>(
    base && universityId && programId && levelId
      ? buildApiUrl(base, 'syllabuses', {
          universityId,
          academicProgramId: programId,
          academicLevelId: levelId,
          isCurrent: 'true',
        })
      : null,
  );
  const syllabusId = syllabuses.status === 'ok' ? (syllabuses.data[0]?.id ?? '') : '';
  const courses = useApiList<Course>(
    base && syllabusId ? buildApiUrl(base, 'courses', { syllabusId }) : null,
  );
  const books = useApiList<Book>(
    base && syllabusId ? buildApiUrl(base, 'books', { syllabusId }) : null,
  );
  const sections = useApiList<SectionSummary>(
    base && bookId ? buildApiUrl(base, `books/${encodeURIComponent(bookId)}/sections`) : null,
  );

  // Opened from a study page: fill in the whole chain once, from the book that was being read.
  const presetDetail = useApiItem<BookDetail>(
    base && presetBook ? buildApiUrl(base, `books/${encodeURIComponent(presetBook)}`) : null,
  );
  const presetSyllabus = useApiItem<{
    id: string;
    universityId: string;
    academicProgramId: string;
    academicLevelId: string;
  }>(
    base && presetDetail.status === 'ok'
      ? buildApiUrl(base, `syllabuses/${encodeURIComponent(presetDetail.data.course.syllabusId)}`)
      : null,
  );
  const applied = useRef(false);
  useEffect(() => {
    if (applied.current || presetDetail.status !== 'ok' || presetSyllabus.status !== 'ok') return;
    applied.current = true;
    setUniversityId(presetSyllabus.data.universityId);
    setProgramId(presetSyllabus.data.academicProgramId);
    setLevelId(presetSyllabus.data.academicLevelId);
    setCourseId(presetDetail.data.courseId);
    setBookId(presetDetail.data.id);
    setSectionId(presetSection);
  }, [presetDetail, presetSyllabus, presetSection]);

  const list = <T,>(state: { status: string; data?: T[] }): T[] =>
    state.status === 'ok' ? (state.data ?? []) : [];
  const booksOfCourse = list(books).filter((book) => !courseId || book.courseId === courseId);
  const chosenSection = list(sections).find((section) => section.id === sectionId);
  const kindOptions = SUGGEST_KINDS.filter(
    (candidate) => !chosenSection || chosenSection.availableKinds.includes(candidate),
  );
  const loadFailed = [universities, programs, levels, syllabuses, courses, books, sections].some(
    (state) => state.status === 'error',
  );

  /** Choosing a step empties every step below it. */
  function choose(step: 'university' | 'program' | 'level' | 'course' | 'book', value: string) {
    const order = ['university', 'program', 'level', 'course', 'book', 'section', 'kind'];
    const below = order.slice(order.indexOf(step) + 1);
    const setters: Record<string, (value: string) => void> = {
      university: setUniversityId,
      program: setProgramId,
      level: setLevelId,
      course: setCourseId,
      book: setBookId,
      section: setSectionId,
      kind: setKind,
    };
    setters[step]!(value);
    for (const name of below) setters[name]!('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!base) return;
    setError(null);
    if (!bookId) return setError(t.needBook);
    if (message.trim().length < 5) return setError(t.tooShort);
    setBusy(true);
    try {
      const response = await fetch(buildApiUrl(base, 'suggestions'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId,
          ...(sectionId ? { sectionId } : {}),
          ...(kind ? { kind } : {}),
          message: message.trim(),
          ...(contact.trim() ? { contact: contact.trim() } : {}),
          website: trap,
        }),
      });
      if (response.status === 429) setError(t.tooMany);
      else if (!response.ok) setError(t.sendError);
      else {
        setSent(true);
        setMessage('');
        setKind('');
        setSectionId('');
      }
    } catch {
      setError(t.sendError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell back={{ href: '/', label: t.back }}>
      <main className="form-page" id="main">
        <h1>{t.title}</h1>
        <p>{t.intro}</p>
        {!base ? (
          <p role="status" className="notice">
            {t.notConnected}
          </p>
        ) : sent ? (
          <div role="status">
            <p className="form-ok">{t.thanks}</p>
            <p className="muted">{t.thanksNote}</p>
            <p className="profile-actions">
              <button type="button" className="primary-button" onClick={() => setSent(false)}>
                {t.another}
              </button>
              <Link href="/">{t.back}</Link>
            </p>
          </div>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="auth-form">
            {loadFailed ? (
              <p role="alert" className="form-error">
                {t.loadError}
              </p>
            ) : null}
            <Choice
              id="suggest-university"
              label={t.university}
              value={universityId}
              placeholder={t.choose}
              options={list(universities).map((item) => ({
                id: item.id,
                label: displayName(item, language),
              }))}
              onChange={(value) => choose('university', value)}
            />
            <Choice
              id="suggest-program"
              label={t.program}
              value={programId}
              placeholder={t.choose}
              disabled={!universityId}
              options={list(programs).map((item) => ({
                id: item.id,
                label: displayName(item, language),
              }))}
              onChange={(value) => choose('program', value)}
            />
            <Choice
              id="suggest-year"
              label={t.year}
              value={levelId}
              placeholder={t.choose}
              disabled={!programId}
              options={list(levels).map((item) => ({
                id: item.id,
                label: displayName(item, language),
              }))}
              onChange={(value) => choose('level', value)}
            />
            <Choice
              id="suggest-subject"
              label={t.subject}
              value={courseId}
              placeholder={t.choose}
              disabled={!syllabusId}
              options={list(courses).map((item) => ({
                id: item.id,
                label: `${item.code} · ${titleFor(item, bn)}`,
              }))}
              onChange={(value) => choose('course', value)}
            />
            <Choice
              id="suggest-book"
              label={t.book}
              value={bookId}
              placeholder={t.choose}
              disabled={!courseId}
              required
              options={booksOfCourse.map((item) => ({ id: item.id, label: titleFor(item, bn) }))}
              onChange={(value) => choose('book', value)}
            />
            {courseId && books.status === 'ok' && booksOfCourse.length === 0 ? (
              <p className="muted">{t.noBooks}</p>
            ) : null}
            <Choice
              id="suggest-section"
              label={t.section}
              value={sectionId}
              placeholder={t.wholeBook}
              disabled={!bookId}
              options={list(sections).map((item) => ({
                id: item.id,
                label: `${item.sequence}. ${titleFor(item, bn)}`,
              }))}
              onChange={(value) => {
                setSectionId(value);
                setKind('');
              }}
            />
            <Choice
              id="suggest-resource"
              label={t.resource}
              value={kind}
              placeholder={t.anyResource}
              disabled={!bookId}
              options={kindOptions.map((item) => ({
                id: item,
                label: KIND_NAMES[language][item]!,
              }))}
              onChange={setKind}
            />
            <div className="field">
              <label htmlFor="suggest-message">{t.message}</label>
              <textarea
                id="suggest-message"
                rows={6}
                maxLength={3000}
                required
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
              <small className="muted">{t.messageHint}</small>
            </div>
            <div className="field">
              <label htmlFor="suggest-contact">{t.contact}</label>
              <input
                id="suggest-contact"
                type="text"
                maxLength={200}
                value={contact}
                onChange={(event) => setContact(event.target.value)}
              />
              <small className="muted">{t.contactHint}</small>
            </div>
            {/* A trap for robots: people never see or fill this field. */}
            <div className="suggest-trap" aria-hidden="true">
              <label htmlFor="suggest-website">Website</label>
              <input
                id="suggest-website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={trap}
                onChange={(event) => setTrap(event.target.value)}
              />
            </div>
            {error ? (
              <p role="alert" className="form-error">
                {error}
              </p>
            ) : null}
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? t.sending : t.send}
            </button>
          </form>
        )}
      </main>
    </PageShell>
  );
}
