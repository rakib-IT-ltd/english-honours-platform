import { describe, expect, it } from 'vitest';
import { STUDY_KINDS } from '../study/study-kinds.js';
import {
  APPROVE_AND_PUBLISH_FROM,
  LANGUAGES,
  OPEN_STATUSES,
  REVISION_STATUSES,
  TRANSITIONS,
  canRestore,
  canTransition,
  checkContent,
  fieldRule,
  type TransitionAction,
} from './revision-rules.js';

const actions = Object.keys(TRANSITIONS) as TransitionAction[];

describe('the revision state machine', () => {
  // The full table: every action against every status, so a change to the rules shows up here.
  const allowed: Record<TransitionAction, string[]> = {
    submit: ['DRAFT'],
    reopen: ['REJECTED', 'SUBMITTED'],
    discard: ['DRAFT', 'REJECTED'],
    open: ['SUBMITTED'],
    approve: ['SUBMITTED', 'IN_REVIEW'],
    reject: ['SUBMITTED', 'IN_REVIEW'],
    publish: ['APPROVED'],
    withdraw: ['PUBLISHED'],
  };

  it.each(actions)('%s is allowed from exactly the intended statuses', (action) => {
    const permitted = REVISION_STATUSES.filter((status) => canTransition(action, status));
    expect(permitted).toEqual(
      REVISION_STATUSES.filter((status) => allowed[action].includes(status)),
    );
  });

  it('only the Owner may open a review, approve, reject, publish or withdraw', () => {
    const ownerOnly = actions.filter((action) => TRANSITIONS[action].ownerOnly).sort();
    expect(ownerOnly).toEqual(['approve', 'open', 'publish', 'reject', 'withdraw']);
  });

  it('an editor can never publish, whatever the status', () => {
    expect(TRANSITIONS.publish.ownerOnly).toBe(true);
    expect(TRANSITIONS.approve.ownerOnly).toBe(true);
  });

  it('nothing leaves a final status', () => {
    for (const status of ['SUPERSEDED', 'WITHDRAWN'] as const) {
      expect(actions.filter((action) => canTransition(action, status))).toEqual([]);
    }
  });

  it('a published version can only be withdrawn (a new version replaces it by publishing)', () => {
    expect(actions.filter((action) => canTransition(action, 'PUBLISHED'))).toEqual(['withdraw']);
  });

  it('every transition ends in a status that exists, and open statuses stay open', () => {
    for (const action of actions) {
      expect(REVISION_STATUSES).toContain(TRANSITIONS[action].to);
    }
    expect(OPEN_STATUSES).not.toContain('PUBLISHED');
    expect(OPEN_STATUSES).not.toContain('SUPERSEDED');
    expect(OPEN_STATUSES).not.toContain('WITHDRAWN');
  });

  it('approve-and-publish starts from a submitted revision only', () => {
    expect([...APPROVE_AND_PUBLISH_FROM]).toEqual(['SUBMITTED', 'IN_REVIEW']);
    expect(APPROVE_AND_PUBLISH_FROM.every((s) => canTransition('approve', s))).toBe(true);
  });

  it('only a version that was live once and is no longer live can be restored', () => {
    const live = new Date();
    expect(canRestore({ status: 'SUPERSEDED', publishedAt: live })).toBe(true);
    expect(canRestore({ status: 'WITHDRAWN', publishedAt: live })).toBe(true);
    expect(canRestore({ status: 'WITHDRAWN', publishedAt: null })).toBe(false); // a discarded draft
    expect(canRestore({ status: 'PUBLISHED', publishedAt: live })).toBe(false);
    expect(canRestore({ status: 'DRAFT', publishedAt: null })).toBe(false);
  });
});

describe('what a unit may hold, by kind and language', () => {
  it('the original text is English only and the Bangla explanation Bangla only', () => {
    expect(fieldRule('ORIGINAL_TEXT', 'bn')).toBeNull();
    expect(fieldRule('ORIGINAL_TEXT', 'en')).toEqual({ text: 'required', note: 'forbidden' });
    expect(fieldRule('BANGLA_EXPLANATION', 'en')).toBeNull();
    expect(fieldRule('BANGLA_EXPLANATION', 'bn')).toEqual({ text: 'required', note: 'forbidden' });
  });

  it('a quotation stays in its original language; Bangla carries only the meaning', () => {
    expect(fieldRule('QUOTATION', 'en')).toEqual({ text: 'required', note: 'optional' });
    expect(fieldRule('QUOTATION', 'bn')).toEqual({ text: 'forbidden', note: 'required' });
  });

  it('every kind has at least one language', () => {
    for (const kind of STUDY_KINDS) {
      expect(LANGUAGES.some((language) => fieldRule(kind, language) !== null)).toBe(true);
    }
  });
});

describe('checkContent', () => {
  const rule = { text: 'required', note: 'optional' } as const;

  it('trims, unifies line endings and turns empty into none', () => {
    const { content, problems } = checkContent(rule, { text: '  a\r\nb  ', note: '   ' }, false);
    expect(content).toEqual({ text: 'a\nb', note: null, example: null });
    expect(problems).toEqual([]);
  });

  it('allows an example sentence on English vocabulary only', () => {
    expect(fieldRule('VOCABULARY', 'en')).toEqual({
      text: 'required',
      note: 'optional',
      example: 'optional',
    });
    expect(fieldRule('VOCABULARY', 'bn')?.example).toBeUndefined();
    const english = fieldRule('VOCABULARY', 'en')!;
    const kept = checkContent(english, { text: 'word', example: '  An example.  ' }, true);
    expect(kept.problems).toEqual([]);
    expect(kept.content.example).toBe('An example.');
    const bangla = fieldRule('VOCABULARY', 'bn')!;
    expect(checkContent(bangla, { text: 'অর্থ', example: 'x' }, false).problems).toEqual([
      'example is not used for this kind of material in this language',
    ]);
    const quotation = fieldRule('QUOTATION', 'en')!;
    expect(checkContent(quotation, { text: 'q', example: 'x' }, false).problems).toHaveLength(1);
  });

  it('refuses a field the kind does not use', () => {
    const { problems } = checkContent(
      { text: 'required', note: 'forbidden' },
      { text: 'a', note: 'b' },
      false,
    );
    expect(problems).toEqual(['note is not used for this kind of material in this language']);
  });

  it('allows an incomplete draft but not an incomplete submission', () => {
    const needsNote = { text: 'forbidden', note: 'required' } as const;
    expect(checkContent(needsNote, { note: 'meaning' }, false).problems).toEqual([]);
    expect(checkContent(rule, { note: 'only a note' }, false).problems).toEqual([]);
    expect(checkContent(rule, { note: 'only a note' }, true).problems).toEqual([
      'text is required before submitting',
    ]);
  });

  it('refuses nothing at all and over-long text', () => {
    expect(checkContent(rule, {}, false).problems).toEqual(['Write some text before saving']);
    expect(checkContent(rule, { text: 'x'.repeat(100_001) }, false).problems.join()).toContain(
      'at most 100000',
    );
  });
});
