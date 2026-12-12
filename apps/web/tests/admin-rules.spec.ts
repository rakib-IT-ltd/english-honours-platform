import { describe, expect, it } from 'vitest';
import {
  editorActions,
  fieldRule,
  isEditable,
  languagesOf,
  submissionProblems,
} from '../src/lib/adminRules';

describe('what each kind of part may hold', () => {
  it('has no Bangla original text and no English Bangla-explanation', () => {
    expect(fieldRule('ORIGINAL_TEXT', 'bn')).toBeNull();
    expect(fieldRule('BANGLA_EXPLANATION', 'en')).toBeNull();
    expect(languagesOf('ORIGINAL_TEXT')).toEqual(['en']);
    expect(languagesOf('BANGLA_EXPLANATION')).toEqual(['bn']);
    expect(languagesOf('SUMMARY')).toEqual(['en', 'bn']);
  });

  it('a Bangla quotation carries only the meaning', () => {
    expect(fieldRule('QUOTATION', 'bn')).toEqual({ text: 'forbidden', note: 'required' });
    expect(fieldRule('QUOTATION', 'en')).toEqual({ text: 'required', note: 'optional' });
  });

  it('lists what stops a submission', () => {
    expect(submissionProblems('SUMMARY', 'en', { text: '  ', note: '' })).toHaveLength(1);
    expect(submissionProblems('SUMMARY', 'en', { text: 'x', note: '' })).toEqual([]);
    expect(submissionProblems('QUOTATION', 'bn', { text: '', note: '' })).toHaveLength(1);
    expect(submissionProblems('QUOTATION', 'bn', { text: '', note: 'অর্থ' })).toEqual([]);
    expect(submissionProblems('ORIGINAL_TEXT', 'bn', { text: 'x', note: '' })).toHaveLength(1);
  });
});

describe('what an editor may do in each status', () => {
  it('edits and submits only drafts', () => {
    expect(isEditable(null)).toBe(true);
    expect(isEditable('DRAFT')).toBe(true);
    for (const status of ['SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'PUBLISHED'] as const) {
      expect(isEditable(status)).toBe(false);
      expect(editorActions(status).save).toBe(false);
      expect(editorActions(status).submit).toBe(false);
    }
  });

  it('can take back a waiting version or reopen a rejected one, but not touch one in review', () => {
    expect(editorActions('SUBMITTED').reopen).toBe(true);
    expect(editorActions('REJECTED').reopen).toBe(true);
    expect(editorActions('IN_REVIEW').reopen).toBe(false);
    expect(editorActions('APPROVED').reopen).toBe(false);
    expect(editorActions('REJECTED').discard).toBe(true);
    expect(editorActions('SUBMITTED').discard).toBe(false);
  });
});
