import type { SupportedLanguage } from '@ehp/shared-types';

/** Wording of the home page's "continue where you left off" card. (Bangla: to review.) */
export interface ContinueStrings {
  title: string;
  progress: (done: number, total: number) => string;
  button: string;
  finished: string;
  review: string;
}

const en: ContinueStrings = {
  title: 'Continue where you left off',
  progress: (done, total) => `${done} of ${total} parts finished`,
  button: 'Continue',
  finished: 'You have finished every part of this book.',
  review: 'Read again',
};

const bn: ContinueStrings = {
  // to review (Bangla wording)
  title: 'যেখানে থেমেছিলেন সেখান থেকে চালিয়ে যান',
  progress: (done, total) => `${total}টি অংশের মধ্যে ${done}টি শেষ`,
  button: 'চালিয়ে যান',
  finished: 'আপনি এই বইয়ের সব অংশ শেষ করেছেন।',
  review: 'আবার পড়ুন',
};

export const CONTINUE_TEXT: Record<SupportedLanguage, ContinueStrings> = { en, bn };
