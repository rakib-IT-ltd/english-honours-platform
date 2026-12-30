'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import {
  act,
  AdminApiError,
  createUnit,
  decide,
  getSection,
  saveDraft,
  setQuestionType,
} from '../../lib/adminApi';
import { languagesOf, submissionProblems } from '../../lib/adminRules';
import type { AdminSection, AdminUnit, Lang } from '../../types/admin';
import { QUESTION_TYPES, type QuestionType, type StudyKind } from '../../types/study';
import { STUDY_TEXT } from '../../lib/studyText';
import { useLanguage } from '../providers/AppProviders';
import { ContentFields, toBody, type FieldValues } from '../admin/ContentFields';
import { StatusBadge } from '../admin/StatusBadge';
import { editHref } from '../../lib/routes';
import { htmlIsEmpty, usesRichEditor } from '../../lib/richText';
import { toValues } from '../admin/UnitEditor';

const ADD_QUESTION: Record<QuestionType, string> = {
  BRIEF: 'Add a brief question',
  SHORT: 'Add a short question',
  BROAD: 'Add a broad question',
};

const LANGUAGE_NAMES: Record<Lang, string> = { en: 'English', bn: 'বাংলা' };

interface Block {
  key: string;
  unit: AdminUnit;
  language: Lang;
  /** The version being edited: the open draft, else what students see now. */
  start: ReturnType<typeof toValues>;
}

function blocksOf(section: AdminSection, kind: StudyKind): Block[] {
  return section.units
    .filter((unit) => unit.kind === kind && !unit.archivedAt)
    .flatMap((unit) =>
      languagesOf(kind).map((language) => {
        const { working, published } = unit.languages[language];
        return {
          key: `${unit.id}:${language}`,
          unit,
          language,
          start: toValues(working ?? published),
        };
      }),
    );
}

function Editing({
  section,
  kind,
  onClose,
  onPublished,
  onSaved,
}: {
  section: AdminSection;
  kind: StudyKind;
  onClose: () => void;
  onPublished: () => void;
  onSaved: () => void;
}) {
  const blocks = blocksOf(section, kind);
  const [values, setValues] = useState<Record<string, FieldValues>>(() =>
    Object.fromEntries(blocks.map((block) => [block.key, block.start])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // A new part (its own unit). Shown automatically when this resource has nothing yet.
  const [adding, setAdding] = useState(blocks.length === 0);
  const isQuestions = kind === 'QUESTION_ANSWER';
  const { language: interfaceLanguage } = useLanguage();
  const groupNames = STUDY_TEXT[interfaceLanguage].questionGroups;
  // the type of each question (sorting changes apply at once), and the type of a new question
  const [types, setTypes] = useState<Record<string, QuestionType | ''>>(() =>
    Object.fromEntries(blocks.map((block) => [block.unit.id, block.unit.questionType ?? ''])),
  );
  const [newType, setNewType] = useState<QuestionType | ''>('');
  const typeChanged = (unit: AdminUnit) => (types[unit.id] ?? '') !== (unit.questionType ?? '');
  const typesChanged = isQuestions && blocks.some((block) => typeChanged(block.unit));
  const languages = languagesOf(kind);
  const [newLanguage, setNewLanguage] = useState<Lang>(languages[0] ?? 'en');
  const [fresh, setFresh] = useState<FieldValues>({ text: '', note: '', example: '', html: '' });
  const freshLanguage: Lang = languages.includes(newLanguage)
    ? newLanguage
    : (languages[0] ?? 'en');
  const freshHasContent =
    (adding &&
      (usesRichEditor(kind, freshLanguage)
        ? !htmlIsEmpty(fresh.html)
        : fresh.text.trim() !== '')) ||
    (adding && fresh.note.trim() !== '');

  const isDirty = (block: Block) => {
    const now = values[block.key] ?? block.start;
    return (
      now.text !== block.start.text ||
      now.note !== block.start.note ||
      now.example !== block.start.example ||
      now.html !== block.start.html
    );
  };
  const anyDirty = blocks.some(isDirty) || freshHasContent || typesChanged;

  useEffect(() => {
    if (!anyDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [anyDirty]);

  const cancel = () => {
    if (anyDirty && !window.confirm('Discard your changes?')) return;
    onClose();
  };

  // Questions are listed in three groups (brief, short, broad, then not sorted), as students see them.
  const groupRank = (block: Block) => {
    const type = types[block.unit.id] ?? '';
    const rank = type === '' ? QUESTION_TYPES.length : QUESTION_TYPES.indexOf(type);
    return rank;
  };
  const orderedBlocks = isQuestions
    ? [...blocks].sort((a, b) => groupRank(a) - groupRank(b))
    : blocks;

  async function save(publish: boolean) {
    setError(null);
    setMessage(null);
    // A block is handled when it changed, or (publishing) when it holds an earlier private draft.
    const todo = blocks.filter((block) => {
      const { working } = block.unit.languages[block.language];
      if (working && working.status !== 'DRAFT') return false;
      return isDirty(block) || (publish && working?.status === 'DRAFT');
    });
    if (todo.length === 0 && !freshHasContent && !typesChanged) {
      setMessage('Nothing to save.');
      return;
    }
    if (publish) {
      const freshProblems = freshHasContent
        ? submissionProblems(kind, freshLanguage, fresh).map(
            (problem) => `New part (${LANGUAGE_NAMES[freshLanguage]}): ${problem}`,
          )
        : [];
      const problems = freshProblems.concat(
        todo.flatMap((block) =>
          submissionProblems(kind, block.language, values[block.key] ?? block.start).map(
            (problem) => `${LANGUAGE_NAMES[block.language]}: ${problem}`,
          ),
        ),
      );
      if (problems.length > 0) {
        setError(problems.join('. '));
        return;
      }
    }
    setBusy(true);
    try {
      if (typesChanged) {
        const done = new Set<string>();
        for (const block of blocks) {
          if (done.has(block.unit.id) || !typeChanged(block.unit)) continue;
          done.add(block.unit.id);
          await setQuestionType(block.unit.id, types[block.unit.id] || null);
        }
      }
      for (const block of todo) {
        const { working } = block.unit.languages[block.language];
        let revision = working;
        if (isDirty(block)) {
          revision = await saveDraft(block.unit.id, block.language, {
            ...toBody(kind, block.language, values[block.key] ?? block.start),
            expectedUpdatedAt: working ? working.updatedAt : null,
          });
        }
        if (publish && revision) {
          await act(revision.id, 'submit');
          await decide(revision.id, 'approve-and-publish', null);
        }
      }
      if (freshHasContent) {
        const created = await createUnit(section.id, {
          kind,
          language: freshLanguage,
          ...toBody(kind, freshLanguage, fresh),
          ...(isQuestions && newType ? { questionType: newType } : {}),
        });
        if (publish) {
          await act(created.revision.id, 'submit');
          await decide(created.revision.id, 'approve-and-publish', null);
        }
      }
      if (publish) onPublished();
      else {
        onSaved();
        setMessage('Saved as a private draft. Students still see the published version.');
      }
    } catch (failure) {
      setError(failure instanceof AdminApiError ? failure.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="owner-edit">
      {isQuestions && typesChanged ? (
        <p className="admin-note">
          Changing a question type shows to students as soon as you save.
        </p>
      ) : null}
      {orderedBlocks.map((block, position) => {
        const { working, published } = block.unit.languages[block.language];
        const group = (types[block.unit.id] || 'OTHER') as QuestionType | 'OTHER';
        const startsGroup =
          isQuestions &&
          (position === 0 ||
            ((types[orderedBlocks[position - 1]?.unit.id ?? ''] || 'OTHER') as string) !== group);
        const locked = Boolean(working && working.status !== 'DRAFT');
        return (
          <section key={block.key} className="owner-edit-block">
            {startsGroup ? <h2 className="study-h3">{groupNames[group]}</h2> : null}
            {isQuestions && block.language === languages[0] ? (
              <div className="admin-field">
                <label htmlFor={`owner-type-${block.unit.id}`}>Question type</label>
                <select
                  id={`owner-type-${block.unit.id}`}
                  value={types[block.unit.id] ?? ''}
                  disabled={busy}
                  onChange={(event) =>
                    setTypes((current) => ({
                      ...current,
                      [block.unit.id]: event.target.value as QuestionType | '',
                    }))
                  }
                >
                  <option value="">Not sorted yet</option>
                  {QUESTION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {groupNames[type]}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <h3>
              {isQuestions ? 'Question' : 'Part'} {block.unit.sequence} ·{' '}
              {LANGUAGE_NAMES[block.language]}{' '}
              {working ? <StatusBadge status={working.status} /> : null}
            </h3>
            {!working && !published ? (
              <p className="admin-note">Not written yet in this language.</p>
            ) : null}
            {working?.status === 'DRAFT' && published ? (
              <p className="admin-note">
                A private draft is open. Students see the published version.
              </p>
            ) : null}
            {locked ? (
              <p className="admin-note">
                This version is waiting in review.{' '}
                <Link href={editHref(section.id, block.unit.id, block.language)}>
                  Open it in the admin editor
                </Link>
              </p>
            ) : (
              <ContentFields
                kind={kind}
                language={block.language}
                values={values[block.key] ?? block.start}
                onChange={(next) => setValues((current) => ({ ...current, [block.key]: next }))}
                disabled={busy}
                idPrefix={`owner-${block.key}`}
              />
            )}
          </section>
        );
      })}
      {adding ? (
        <section className="owner-edit-block">
          <h3>{isQuestions ? 'New question' : 'New part'}</h3>
          {isQuestions ? (
            <div className="admin-field">
              <label htmlFor="owner-new-type">Question type</label>
              <select
                id="owner-new-type"
                value={newType}
                disabled={busy}
                onChange={(event) => setNewType(event.target.value as QuestionType | '')}
              >
                <option value="">Not sorted yet</option>
                {QUESTION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {groupNames[type]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {languages.length > 1 ? (
            <div className="admin-field">
              <label htmlFor="owner-new-language">Language</label>
              <select
                id="owner-new-language"
                value={freshLanguage}
                disabled={busy}
                onChange={(event) => {
                  setNewLanguage(event.target.value as Lang);
                  setFresh({ text: '', note: '', example: '', html: '' });
                }}
              >
                {languages.map((option) => (
                  <option key={option} value={option}>
                    {LANGUAGE_NAMES[option]}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <ContentFields
            key={`new-${kind}-${freshLanguage}`}
            kind={kind}
            language={freshLanguage}
            values={fresh}
            onChange={setFresh}
            disabled={busy}
            idPrefix="owner-new"
          />
        </section>
      ) : isQuestions ? (
        <p className="owner-add-question">
          {QUESTION_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              className="study-secondary"
              disabled={busy}
              onClick={() => {
                setNewType(type);
                setAdding(true);
              }}
            >
              {ADD_QUESTION[type]}
            </button>
          ))}
        </p>
      ) : (
        <p>
          <button
            type="button"
            className="study-secondary"
            disabled={busy}
            onClick={() => setAdding(true)}
          >
            Add a part
          </button>
        </p>
      )}
      {error ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
      <div className="study-actions owner-edit-actions">
        <button
          type="button"
          className="study-secondary"
          disabled={busy || !anyDirty}
          onClick={() => void save(false)}
        >
          Save changes
        </button>
        <button
          type="button"
          className="study-primary"
          disabled={busy}
          onClick={() => void save(true)}
        >
          Save and publish
        </button>
        <button type="button" className="study-secondary" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
      <p className="admin-note">
        “Save changes” keeps your work as a private draft. Students only see a change after “Save
        and publish”.
      </p>
    </div>
  );
}

/** The Owner's in-place editor for one resource of one section, shown instead of the reading text. */
export function OwnerEditPanel({
  sectionId,
  kind,
  onClose,
  onPublished,
}: {
  sectionId: string;
  kind: StudyKind;
  onClose: () => void;
  onPublished: () => void;
}) {
  const { state, reload } = useAdminLoad(`owner-edit:${sectionId}`, () => getSection(sectionId));
  if (state.status === 'loading' || state.status === 'idle') return <p role="status">Loading…</p>;
  if (state.status === 'error') {
    return (
      <div className="owner-edit">
        <p role="alert" className="admin-error">
          {state.error.message}
        </p>
        <button type="button" className="study-secondary" onClick={onClose}>
          Close
        </button>
      </div>
    );
  }
  return (
    <Editing
      section={state.data}
      kind={kind}
      onClose={onClose}
      onPublished={onPublished}
      onSaved={reload}
    />
  );
}
