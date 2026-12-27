import type { SupportedLanguage } from '@ehp/shared-types';

/** Wording of the home page's "word of the day" card. (Bangla: to review.) */
export interface WordStrings {
  title: string;
  from: string;
  more: string;
}

const en: WordStrings = {
  title: 'Word of the day',
  from: 'From',
  more: 'More words from this book',
};

const bn: WordStrings = {
  // to review (Bangla wording)
  title: 'আজকের শব্দ',
  from: 'যে বই থেকে',
  more: 'এই বইয়ের আরও শব্দ',
};

export const WORD_TEXT: Record<SupportedLanguage, WordStrings> = { en, bn };
