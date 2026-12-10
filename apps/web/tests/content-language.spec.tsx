import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { StudyFrame } from '../src/components/study/StudyFrame';
import { StudyItems } from '../src/components/study/StudyItems';
import { versionOf, type StudyItem, type StudyKind } from '../src/types/study';

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

// Clearly labelled TEST data only: not real academic material.
const version = (text: string | null, note: string | null = null) => ({
  text,
  note,
  version: 1,
  publishedAt: null,
});

function unit(
  id: string,
  kind: StudyKind,
  en: ReturnType<typeof version> | null,
  bn: ReturnType<typeof version> | null,
): StudyItem {
  return {
    id,
    kind,
    sequence: 1,
    textEn: en?.text ?? null,
    textBn: bn?.text ?? null,
    noteEn: en?.note ?? null,
    noteBn: bn?.note ?? null,
    languages: { en, bn },
    supportsItemId: null,
  };
}

function show(kind: StudyKind, items: StudyItem[], extra: Record<string, unknown> = {}) {
  return render(
    <AppProviders>
      <StudyFrame bookId="b1" active="reading" header={null}>
        <StudyItems kind={kind} items={items} language="en" {...extra} />
      </StudyFrame>
    </AppProviders>,
  );
}

const partSwitches = () => screen.getAllByRole('group', { name: 'Language of this part' });
const contentGroup = () => screen.getByRole('group', { name: 'Study material language' });
const bothSummary = [
  unit('a', 'SUMMARY', version('Test summary A'), version('পরীক্ষা সারাংশ এ')),
  unit('b', 'SUMMARY', version('Test summary B'), version('পরীক্ষা সারাংশ বি')),
];

describe('versionOf', () => {
  it('reads the languages block and treats empty or missing languages as not published', () => {
    const item = unit('x', 'SUMMARY', version('Only English'), null);
    expect(versionOf(item, 'en')?.text).toBe('Only English');
    expect(versionOf(item, 'bn')).toBeNull();
    expect(versionOf(unit('y', 'SUMMARY', version(null), null), 'en')).toBeNull();
  });

  it('falls back to the flat fields when the API sent no languages block', () => {
    const flat: StudyItem = {
      id: 'f',
      kind: 'SUMMARY',
      sequence: 1,
      textEn: 'Flat English',
      textBn: null,
      noteEn: null,
      noteBn: 'নোট',
    };
    expect(versionOf(flat, 'en')?.text).toBe('Flat English');
    expect(versionOf(flat, 'bn')?.note).toBe('নোট');
  });
});

describe('Two separate language settings', () => {
  it('opens study material in English by default, one language at a time', () => {
    show('SUMMARY', bothSummary);
    expect(screen.getByText('Test summary A')).toBeTruthy();
    expect(screen.queryByText('পরীক্ষা সারাংশ এ')).toBeNull();
  });

  it('the study-material default does not change the interface language, and the reverse', () => {
    show('SUMMARY', bothSummary);
    fireEvent.click(within(contentGroup()).getByRole('button', { name: 'বাংলা' }));
    expect(screen.getByText('পরীক্ষা সারাংশ এ')).toBeTruthy();
    expect(screen.getByText('পরীক্ষা সারাংশ বি')).toBeTruthy();
    // the page labels are still English
    expect(screen.getByText('Study material language')).toBeTruthy();
    expect(document.documentElement.lang).toBe('en');
    // now change the interface language: the material stays in Bangla
    fireEvent.click(document.querySelector('.study-lang') as HTMLButtonElement);
    expect(document.documentElement.lang).toBe('bn');
    expect(screen.getByText('পরীক্ষা সারাংশ এ')).toBeTruthy();
    // the interface is now Bangla, so the setting's own label is too, and it is still on Bangla
    const group = screen.getByRole('group', { name: 'পাঠ-উপকরণের ভাষা' });
    expect(within(group).getByRole('button', { name: 'বাংলা' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('remembers the default in this browser when signed out, and it starts there next time', () => {
    const first = show('SUMMARY', bothSummary);
    fireEvent.click(within(contentGroup()).getByRole('button', { name: 'বাংলা' }));
    expect(window.localStorage.getItem('ehp.contentLanguage')).toBe('bn');
    first.unmount();
    show('SUMMARY', bothSummary);
    expect(screen.getByText('পরীক্ষা সারাংশ এ')).toBeTruthy();
  });
});

describe('Switching one part', () => {
  it('changes only that part and leaves the others where they were', () => {
    show('SUMMARY', bothSummary);
    const switches = partSwitches();
    // each summary has its own switch; the page default is a separate group
    fireEvent.click(within(switches[0]!).getByRole('button', { name: 'Show in Bangla' }));
    expect(screen.getByText('পরীক্ষা সারাংশ এ')).toBeTruthy();
    expect(screen.queryByText('Test summary A')).toBeNull();
    expect(screen.getByText('Test summary B')).toBeTruthy();
    expect(screen.queryByText('পরীক্ষা সারাংশ বি')).toBeNull();
  });

  it('can be switched back, and going back to the default forgets the override', () => {
    show('SUMMARY', bothSummary);
    const first = () => within(partSwitches()[0]!);
    fireEvent.click(first().getByRole('button', { name: 'Show in Bangla' }));
    expect(JSON.parse(window.localStorage.getItem('ehp.unitLanguage.v1') ?? '{}')).toEqual({
      a: 'bn',
    });
    fireEvent.click(first().getByRole('button', { name: 'Show in English' }));
    expect(screen.getByText('Test summary A')).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem('ehp.unitLanguage.v1') ?? '{}')).toEqual({});
  });

  it('keeps a part-level choice when the default changes', () => {
    show('SUMMARY', bothSummary);
    const switches = partSwitches();
    fireEvent.click(within(switches[0]!).getByRole('button', { name: 'Show in Bangla' }));
    fireEvent.click(within(contentGroup()).getByRole('button', { name: 'বাংলা' }));
    expect(screen.getByText('পরীক্ষা সারাংশ এ')).toBeTruthy();
    expect(screen.getByText('পরীক্ষা সারাংশ বি')).toBeTruthy();
  });
});

describe('Bangla not published yet', () => {
  it('shows the English text with a notice, never an empty block', () => {
    window.localStorage.setItem('ehp.contentLanguage', 'bn');
    show('SUMMARY', [unit('a', 'SUMMARY', version('English only'), null)]);
    expect(screen.getByText('English only')).toBeTruthy();
    expect(screen.getByText('The Bangla version is not available yet.')).toBeTruthy();
    // nothing to switch to, so there is no per-part switch (only the page default remains)
    expect(screen.queryAllByRole('group', { name: 'Language of this part' })).toHaveLength(0);
  });

  it('shows no notice when the language asked for is the one that exists', () => {
    show('SUMMARY', [unit('a', 'SUMMARY', version('English only'), null)]);
    expect(screen.queryByText(/not available yet/)).toBeNull();
  });

  it('shows Bangla when only Bangla exists, with a notice for English', () => {
    show('SUMMARY', [unit('a', 'SUMMARY', null, version('শুধু বাংলা'))]);
    expect(screen.getByText('শুধু বাংলা')).toBeTruthy();
    expect(screen.getByText('The English version is not available yet.')).toBeTruthy();
  });
});

describe('Quotations', () => {
  const quote = unit(
    'q',
    'QUOTATION',
    version('Test quotation', 'English meaning'),
    version(null, 'বাংলা অর্থ'),
  );

  it('keeps the quotation in its original language and switches only its meaning', () => {
    show('QUOTATION', [quote]);
    expect(screen.getByText('Test quotation')).toBeTruthy();
    expect(screen.getByText('English meaning')).toBeTruthy();
    const own = partSwitches()[0]!;
    fireEvent.click(within(own).getByRole('button', { name: 'Show in Bangla' }));
    expect(screen.getByText('Test quotation')).toBeTruthy();
    expect(screen.getByText('বাংলা অর্থ')).toBeTruthy();
    expect(screen.queryByText('English meaning')).toBeNull();
  });

  it('falls back to the English meaning with a notice when the Bangla meaning is missing', () => {
    window.localStorage.setItem('ehp.contentLanguage', 'bn');
    show('QUOTATION', [
      unit('q2', 'QUOTATION', version('Another quotation', 'Only English'), null),
    ]);
    expect(screen.getByText('Only English')).toBeTruthy();
    expect(screen.getByText('The Bangla version is not available yet.')).toBeTruthy();
  });
});

describe('Questions and answers', () => {
  it('shows question and answer in the chosen language', () => {
    const qa = unit(
      'qa',
      'QUESTION_ANSWER',
      version('Test question?', 'Test answer.'),
      version('পরীক্ষা প্রশ্ন?', 'পরীক্ষা উত্তর।'),
    );
    show('QUESTION_ANSWER', [qa]);
    expect(screen.getByText('Test question?')).toBeTruthy();
    expect(screen.getByText('Test answer.')).toBeTruthy();
    fireEvent.click(within(partSwitches()[0]!).getByRole('button', { name: 'Show in Bangla' }));
    expect(screen.getByText('পরীক্ষা প্রশ্ন?')).toBeTruthy();
    expect(screen.getByText('পরীক্ষা উত্তর।')).toBeTruthy();
    expect(screen.queryByText('Test answer.')).toBeNull();
  });
});

describe('Original text and the linked Bangla explanation', () => {
  const original = [unit('o1', 'ORIGINAL_TEXT', version('Test original paragraph.'), null)];
  const explanation = [unit('e1', 'BANGLA_EXPLANATION', null, version('পরীক্ষামূলক ব্যাখ্যা'))];

  it('shows the English original first and offers the explanation behind one switch', () => {
    show('ORIGINAL_TEXT', original, { sectionId: 's1', banglaExplanation: explanation });
    expect(screen.getByText('Test original paragraph.')).toBeTruthy();
    expect(screen.queryByText('পরীক্ষামূলক ব্যাখ্যা')).toBeNull();
    const own = partSwitches()[0]!;
    fireEvent.click(within(own).getByRole('button', { name: 'Show in Bangla' }));
    expect(screen.getByText('পরীক্ষামূলক ব্যাখ্যা')).toBeTruthy();
    expect(screen.getByText('Bangla explanation (not a translation)')).toBeTruthy();
    expect(screen.queryByText('Test original paragraph.')).toBeNull();
  });

  it('opens on the explanation when the default is Bangla', () => {
    window.localStorage.setItem('ehp.contentLanguage', 'bn');
    show('ORIGINAL_TEXT', original, { sectionId: 's1', banglaExplanation: explanation });
    expect(screen.getByText('পরীক্ষামূলক ব্যাখ্যা')).toBeTruthy();
  });

  it('offers no switch when the section has no Bangla explanation, and says so when asked for Bangla', () => {
    window.localStorage.setItem('ehp.contentLanguage', 'bn');
    show('ORIGINAL_TEXT', original, { sectionId: 's1', banglaExplanation: [] });
    expect(screen.getByText('Test original paragraph.')).toBeTruthy();
    expect(screen.getByText('The Bangla version is not available yet.')).toBeTruthy();
    expect(screen.queryAllByRole('group', { name: 'Language of this part' })).toHaveLength(0);
  });

  it('has no switch on the all-sections resource page (no section to link)', () => {
    show('ORIGINAL_TEXT', original);
    expect(screen.queryAllByRole('group', { name: 'Language of this part' })).toHaveLength(0);
  });
});
