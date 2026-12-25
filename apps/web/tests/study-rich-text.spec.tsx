import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { StudyItems } from '../src/components/study/StudyItems';
import type { StudyItem } from '../src/types/study';

afterEach(cleanup);

// Clearly labelled TEST data only: not real academic material.
const unit = (html: string | null): StudyItem => ({
  id: 'u1',
  kind: 'SUMMARY',
  sequence: 1,
  textEn: 'Test plain text',
  textBn: null,
  noteEn: null,
  noteBn: null,
  languages: {
    en: { text: 'Test plain text', html, note: null, version: 1, publishedAt: null },
    bn: null,
  },
});

describe('formatted study text', () => {
  it('shows the formatted version to students, with its formatting', () => {
    const { container } = render(
      <AppProviders>
        <StudyItems
          kind="SUMMARY"
          language="en"
          items={[
            unit(
              '<p style="text-align: center"><strong>Test bold</strong></p><ul><li>One</li></ul>',
            ),
          ]}
        />
      </AppProviders>,
    );
    const rich = container.querySelector('.rich-text');
    expect(rich).not.toBeNull();
    expect(rich?.querySelector('strong')?.textContent).toBe('Test bold');
    expect(rich?.querySelector('li')?.textContent).toBe('One');
    expect(container.textContent).not.toContain('Test plain text');
  });

  it('keeps showing plain units exactly as before', () => {
    const { container } = render(
      <AppProviders>
        <StudyItems kind="SUMMARY" language="en" items={[unit(null)]} />
      </AppProviders>,
    );
    expect(container.querySelector('.rich-text')).toBeNull();
    expect(container.querySelector('p')?.textContent).toBe('Test plain text');
  });
});

describe('questions in three groups', () => {
  const question = (
    id: string,
    type: 'BRIEF' | 'SHORT' | 'BROAD' | null,
    text: string,
  ): StudyItem => ({
    ...unit(null),
    id,
    kind: 'QUESTION_ANSWER',
    questionType: type,
    textEn: text,
    languages: {
      en: { text, html: null, note: 'Test answer', version: 1, publishedAt: null },
      bn: null,
    },
  });
  const render3 = (items: StudyItem[]) =>
    render(
      <AppProviders>
        <StudyItems kind="QUESTION_ANSWER" language="en" items={items} />
      </AppProviders>,
    );

  it('shows brief, then short, then broad questions under their own headings', () => {
    const { container } = render3([
      question('c', 'BROAD', 'Test broad one?'),
      question('a', 'BRIEF', 'Test brief one?'),
      question('b', 'SHORT', 'Test short one?'),
    ]);
    const headings = Array.from(container.querySelectorAll('h3')).map((h) => h.textContent);
    expect(headings).toEqual(['Brief questions', 'Short questions', 'Broad questions']);
    const text = container.textContent ?? '';
    expect(text.indexOf('Test brief one?')).toBeLessThan(text.indexOf('Test short one?'));
    expect(text.indexOf('Test short one?')).toBeLessThan(text.indexOf('Test broad one?'));
  });

  it('keeps questions that are not sorted yet together, and shows no headings if none are sorted', () => {
    const mixed = render3([
      question('a', 'BRIEF', 'Test brief one?'),
      question('z', null, 'Test old one?'),
    ]);
    expect(Array.from(mixed.container.querySelectorAll('h3')).map((h) => h.textContent)).toEqual([
      'Brief questions',
      'Other questions',
    ]);
    cleanup();
    const old = render3([question('z', null, 'Test old one?')]);
    expect(old.container.querySelectorAll('h3').length).toBe(0);
  });
});
