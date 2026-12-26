import type { SupportedLanguage } from '@ehp/shared-types';

/** Wording of the search page. (Bangla: to review.) */
export interface SearchStrings {
  link: string;
  title: string;
  intro: string;
  label: string;
  placeholder: string;
  button: string;
  tooShort: string;
  searching: string;
  none: string;
  notConnected: string;
  error: string;
  books: string;
  sections: string;
  material: string;
  inQuestion: string;
  inAnswer: string;
  back: string;
  inBook: string;
}

const en: SearchStrings = {
  link: 'Search',
  title: 'Search',
  intro: 'Find a book, a part of a book, or any question, answer, summary or note.',
  label: 'What are you looking for?',
  placeholder: 'For example: irony, Bacon, Mr Pickwick',
  button: 'Search',
  tooShort: 'Type at least two letters.',
  searching: 'Searching…',
  none: 'Nothing found. Try another word, or fewer words.',
  notConnected: 'Search is not available in this preview yet.',
  error: 'Search could not be done now. Please try again.',
  books: 'Books',
  sections: 'Parts of books',
  material: 'Study material',
  inQuestion: 'In the question',
  inAnswer: 'In the answer',
  back: 'Back to home',
  inBook: 'in',
};

const bn: SearchStrings = {
  // to review (Bangla wording)
  link: 'খুঁজুন',
  title: 'খুঁজুন',
  intro: 'বই, বইয়ের অংশ, অথবা যেকোনো প্রশ্ন, উত্তর, সারাংশ বা নোট খুঁজে নিন।',
  label: 'কী খুঁজছেন?',
  placeholder: 'যেমন: irony, Bacon, Mr Pickwick',
  button: 'খুঁজুন',
  tooShort: 'অন্তত দুটি অক্ষর লিখুন।',
  searching: 'খোঁজা হচ্ছে…',
  none: 'কিছু পাওয়া যায়নি। অন্য শব্দ বা কম শব্দ দিয়ে চেষ্টা করুন।',
  notConnected: 'এই প্রিভিউতে খোঁজার সুবিধা এখনো নেই।',
  error: 'এখন খোঁজা যাচ্ছে না। অনুগ্রহ করে আবার চেষ্টা করুন।',
  books: 'বই',
  sections: 'বইয়ের অংশ',
  material: 'পাঠ-উপকরণ',
  inQuestion: 'প্রশ্নে',
  inAnswer: 'উত্তরে',
  back: 'হোমে ফিরুন',
  inBook: 'বই:',
};

export const SEARCH_TEXT: Record<SupportedLanguage, SearchStrings> = { en, bn };
