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
