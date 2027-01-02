// The rules of the content workflow, as plain data and pure functions (no database, no HTTP), so
// every rule can be tested exhaustively. The service applies them inside database transactions.
import type { StudyKind } from '../study/study-kinds.js';

export const REVISION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'IN_REVIEW',
  'APPROVED',
  'PUBLISHED',
  'REJECTED',
  'SUPERSEDED',
  'WITHDRAWN',
] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

export const LANGUAGES = ['en', 'bn'] as const;
export type Language = (typeof LANGUAGES)[number];

export function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'bn';
}

/** The statuses of a revision that is still being worked on (one per unit and language at most). */
export const OPEN_STATUSES: readonly RevisionStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
];

/** An action that moves one revision from one status to another. */
export type TransitionAction =
  'submit' | 'reopen' | 'discard' | 'open' | 'approve' | 'reject' | 'publish' | 'withdraw';

interface TransitionRule {
  from: readonly RevisionStatus[];
  to: RevisionStatus;
  /** Only the Owner may do it (the service checks this again, whatever the route allowed). */
  ownerOnly: boolean;
  /** Audit-trail action name. */
  event: string;
}

/**
 * The whole state machine. A client can only ask for an ACTION; it can never name a status.
 * Approve-and-publish and restore are compositions of these (see RevisionsService).
 */
export const TRANSITIONS: Record<TransitionAction, TransitionRule> = {
  submit: { from: ['DRAFT'], to: 'SUBMITTED', ownerOnly: false, event: 'SUBMITTED' },
  // A rejected revision goes back to its editor; a submission can be pulled back before review starts.
  reopen: { from: ['REJECTED', 'SUBMITTED'], to: 'DRAFT', ownerOnly: false, event: 'REOPENED' },
  // Abandon a working copy that was never published, so the unit is not blocked by it.
  discard: { from: ['DRAFT', 'REJECTED'], to: 'WITHDRAWN', ownerOnly: false, event: 'DISCARDED' },
  open: { from: ['SUBMITTED'], to: 'IN_REVIEW', ownerOnly: true, event: 'REVIEW_STARTED' },
  approve: { from: ['SUBMITTED', 'IN_REVIEW'], to: 'APPROVED', ownerOnly: true, event: 'APPROVED' },
  reject: { from: ['SUBMITTED', 'IN_REVIEW'], to: 'REJECTED', ownerOnly: true, event: 'REJECTED' },
  publish: { from: ['APPROVED'], to: 'PUBLISHED', ownerOnly: true, event: 'PUBLISHED' },
  withdraw: { from: ['PUBLISHED'], to: 'WITHDRAWN', ownerOnly: true, event: 'WITHDRAWN' },
};

export function canTransition(action: TransitionAction, status: RevisionStatus): boolean {
  return TRANSITIONS[action].from.includes(status);
}

/** Statuses from which "approve and publish" starts (the Owner's default button). */
export const APPROVE_AND_PUBLISH_FROM: readonly RevisionStatus[] = ['SUBMITTED', 'IN_REVIEW'];

/** A published version can be brought back only if it was live once and is no longer. */
export function canRestore(revision: {
  status: RevisionStatus;
  publishedAt: Date | null;
}): boolean {
  return (
    revision.publishedAt !== null &&
    (revision.status === 'SUPERSEDED' || revision.status === 'WITHDRAWN')
  );
}

// ---------- What each kind of unit holds, per language (docs/adr/0008, field mapping) ----------

type Presence = 'required' | 'optional' | 'forbidden';
export interface FieldRule {
  text: Presence;
  note: Presence;
  /** An example sentence; left out (forbidden) for every kind except English vocabulary. */
  example?: Presence;
}

const BOTH_TEXT_ONLY: FieldRule = { text: 'required', note: 'forbidden' };

/**
 * Which of `text` / `note` a unit of this kind may carry in this language, or null when the kind has
 * no version in that language at all (the original text is English; the Bangla explanation is Bangla).
 */
export function fieldRule(kind: StudyKind, language: Language): FieldRule | null {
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
      // The quotation stays in its original language; Bangla carries only the meaning.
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

export const MAX_TEXT_LENGTH = 100_000;
export const MAX_NOTE_LENGTH = 20_000;
export const MAX_COMMENT_LENGTH = 2_000;

export interface NormalisedContent {
  text: string | null;
  note: string | null;
  example: string | null;
}

function clean(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.replace(/\r\n/g, '\n').trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * Normalises what an editor typed (empty becomes none, line endings unified) and checks it against
 * the field rule. Returns the problems found; an empty list means the content is acceptable as a
 * DRAFT. `forSubmission` also demands every required field.
 */
export function checkContent(
  rule: FieldRule,
  input: { text?: string | null; note?: string | null; example?: string | null },
  forSubmission: boolean,
): { content: NormalisedContent; problems: string[] } {
  const content: NormalisedContent = {
    text: clean(input.text),
    note: clean(input.note),
    example: clean(input.example),
  };
  const problems: string[] = [];
  const fields = [
    ['text', MAX_TEXT_LENGTH],
    ['note', MAX_NOTE_LENGTH],
    ['example', MAX_NOTE_LENGTH],
  ] as const;
  for (const [field, max] of fields) {
    const value = content[field];
    const presence = rule[field] ?? 'forbidden';
    if (presence === 'forbidden' && value !== null) {
      problems.push(`${field} is not used for this kind of material in this language`);
    }
    if (value !== null && value.length > max) {
      problems.push(`${field} must be at most ${max} characters`);
    }
    if (forSubmission && presence === 'required' && value === null) {
      problems.push(`${field} is required before submitting`);
    }
  }
  if (content.text === null && content.note === null) {
    problems.push('Write some text before saving');
  }
  return { content, problems };
}
