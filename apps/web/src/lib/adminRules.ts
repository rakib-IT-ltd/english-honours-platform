import type { StudyKind } from '../types/study';
import { htmlIsEmpty, usesRichEditor } from './richText';
import type { Lang, RevisionStatus } from '../types/admin';

// What each kind of unit may hold in each language. This mirrors the server's rules
// (backend/api/src/admin/revision-rules.ts) only so the form shows the right boxes; the server
// checks everything again and is the authority.

type Presence = 'required' | 'optional' | 'forbidden';

export interface FieldRule {
  text: Presence;
  note: Presence;
  /** An example sentence; absent means not used. */
  example?: Presence;
}

export const KIND_LABELS: Record<StudyKind, string> = {
  ORIGINAL_TEXT: 'Original text',
  BANGLA_EXPLANATION: 'Bangla explanation',
  SUMMARY: 'Summary',
  CRITICAL_ANALYSIS: 'Critical analysis',
  QUOTATION: 'Quotation',
  QUESTION_ANSWER: 'Question and answer',
  VOCABULARY: 'Vocabulary',
  CENTRAL_IDEA: 'Central idea',
  NOTES: 'Studio section',
};

export const KINDS_IN_ORDER: readonly StudyKind[] = [
  'ORIGINAL_TEXT',
  'BANGLA_EXPLANATION',
  'SUMMARY',
  'CRITICAL_ANALYSIS',
  'CENTRAL_IDEA',
  'QUOTATION',
  'QUESTION_ANSWER',
  'VOCABULARY',
];

const BOTH_TEXT_ONLY: FieldRule = { text: 'required', note: 'forbidden' };

/** Null when the kind has no version in that language at all. */
export function fieldRule(kind: StudyKind, language: Lang): FieldRule | null {
  switch (kind) {
    case 'ORIGINAL_TEXT':
      return language === 'en' ? BOTH_TEXT_ONLY : null;
    case 'BANGLA_EXPLANATION':
      return language === 'bn' ? BOTH_TEXT_ONLY : null;
    case 'SUMMARY':
    case 'CRITICAL_ANALYSIS':
    case 'CENTRAL_IDEA':
    case 'NOTES':
      return BOTH_TEXT_ONLY;
    case 'QUOTATION':
      return language === 'en'
        ? { text: 'required', note: 'optional' }
        : { text: 'forbidden', note: 'required' };
    case 'QUESTION_ANSWER':
      return { text: 'required', note: 'optional' };
    case 'VOCABULARY':
      return language === 'en'
        ? { text: 'required', note: 'optional', example: 'optional' }
        : { text: 'required', note: 'forbidden' };
  }
}

export function languagesOf(kind: StudyKind): Lang[] {
  return (['en', 'bn'] as const).filter((language) => fieldRule(kind, language) !== null);
}

/** What the boxes are called, in plain words, for this kind and language. */
export function fieldLabels(
  kind: StudyKind,
  language: Lang,
): { text: string; note: string; example: string } {
  switch (kind) {
    case 'QUOTATION':
      return language === 'en'
        ? { text: 'Quotation', note: 'Meaning or context (optional)', example: '' }
        : { text: '', note: 'Bangla meaning', example: '' };
    case 'QUESTION_ANSWER':
      return { text: 'Question', note: 'Answer (optional)', example: '' };
    case 'VOCABULARY':
      return language === 'en'
        ? {
            text: 'Word',
            note: 'English explanation (optional)',
            example: 'Example sentence (optional)',
          }
        : { text: 'Bangla meaning', note: '', example: '' };
    default:
      return { text: KIND_LABELS[kind], note: '', example: '' };
  }
}

export const LANGUAGE_NAMES: Record<Lang, string> = { en: 'English', bn: 'Bangla' };

export const STATUS_LABELS: Record<RevisionStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Waiting for review',
  IN_REVIEW: 'Being reviewed',
  APPROVED: 'Approved, not yet published',
  PUBLISHED: 'Published',
  REJECTED: 'Sent back',
  SUPERSEDED: 'Replaced by a newer version',
  WITHDRAWN: 'Withdrawn',
};

/** An editor may change the text only while the version is a draft. */
export function isEditable(status: RevisionStatus | null): boolean {
  return status === null || status === 'DRAFT';
}

/** Which of the editor's own actions the status allows (the server enforces it again). */
export function editorActions(status: RevisionStatus | null): {
  save: boolean;
  submit: boolean;
  reopen: boolean;
  discard: boolean;
} {
  return {
    save: status === null || status === 'DRAFT',
    submit: status === 'DRAFT',
    reopen: status === 'SUBMITTED' || status === 'REJECTED',
    discard: status === 'DRAFT' || status === 'REJECTED',
  };
}

/** Problems that stop a version from being submitted (the same checks the server makes). */
export function submissionProblems(
  kind: StudyKind,
  language: Lang,
  values: { text: string; note: string; html?: string },
): string[] {
  const rule = fieldRule(kind, language);
  if (!rule) return ['This unit has no version in this language'];
  const labels = fieldLabels(kind, language);
  const problems: string[] = [];
  const textEmpty =
    values.html !== undefined && usesRichEditor(kind, language)
      ? htmlIsEmpty(values.html)
      : values.text.trim() === '';
  if (rule.text === 'required' && textEmpty) {
    problems.push(`${labels.text || 'Text'} is required`);
  }
  if (rule.note === 'required' && values.note.trim() === '') {
    problems.push(`${labels.note || 'Note'} is required`);
  }
  return problems;
}

/** The Owner's decisions the status allows (the server enforces it again). */
export function ownerActions(
  status: RevisionStatus,
  hasBeenLive: boolean,
): {
  open: boolean;
  approveAndPublish: boolean;
  approve: boolean;
  reject: boolean;
  publish: boolean;
  withdraw: boolean;
  restore: boolean;
} {
  const waiting = status === 'SUBMITTED' || status === 'IN_REVIEW';
  return {
    open: status === 'SUBMITTED',
    approveAndPublish: waiting,
    approve: waiting,
    reject: waiting,
    publish: status === 'APPROVED',
    withdraw: status === 'PUBLISHED',
    restore: (status === 'SUPERSEDED' || status === 'WITHDRAWN') && hasBeenLive,
  };
}
