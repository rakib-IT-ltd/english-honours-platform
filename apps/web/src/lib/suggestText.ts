import type { SupportedLanguage } from '@ehp/shared-types';

/** Wording of the "Suggest an improvement" form and the Owner's inbox. (Bangla: to review.) */
export interface SuggestStrings {
  link: string;
  title: string;
  intro: string;
  university: string;
  program: string;
  year: string;
  subject: string;
  book: string;
  section: string;
  resource: string;
  choose: string;
  wholeBook: string;
  anyResource: string;
  message: string;
  messageHint: string;
  contact: string;
  contactHint: string;
  send: string;
  sending: string;
  thanks: string;
  thanksNote: string;
  another: string;
  back: string;
  noBooks: string;
  notConnected: string;
  loadError: string;
  needBook: string;
  tooShort: string;
  sendError: string;
  tooMany: string;
}

const en: SuggestStrings = {
  link: 'Suggest an improvement',
  title: 'Suggest an improvement',
  intro:
    'Found a mistake or something missing? Tell us. Your suggestion goes to the platform owner, who decides what is changed. It never changes the study material by itself.',
  university: 'University',
  program: 'Program',
  year: 'Academic year',
  subject: 'Subject',
  book: 'Book',
  section: 'Section',
  resource: 'Study resource',
  choose: 'Choose…',
  wholeBook: 'The whole book',
  anyResource: 'Not about one resource',
  message: 'Your suggestion',
  messageHint: 'Describe the mistake, what is missing, or how it could be better.',
  contact: 'Your name or e-mail (optional)',
  contactHint: 'Only if you would like us to be able to reach you.',
  send: 'Send suggestion',
  sending: 'Please wait…',
  thanks: 'Thank you. Your suggestion has been received.',
  thanksNote: 'The owner will read it. Study material is changed only after that review.',
  another: 'Send another suggestion',
  back: 'Back to home',
  noBooks: 'No books are available for this choice yet.',
  notConnected: 'Suggestions are not available in this preview yet.',
  loadError: 'Could not load the choices. Please try again.',
  needBook: 'Please choose the book your suggestion is about.',
  tooShort: 'Please write at least 5 characters.',
  sendError: 'Your suggestion could not be sent. Please try again.',
  tooMany: 'You have sent several suggestions already. Please try again in a few minutes.',
};

const bn: SuggestStrings = {
  // to review
  link: 'উন্নয়নের পরামর্শ দিন',
  title: 'উন্নয়নের পরামর্শ দিন',
  intro:
    'কোনো ভুল বা অসম্পূর্ণতা চোখে পড়েছে? আমাদের জানান। আপনার পরামর্শ প্ল্যাটফর্মের মালিকের কাছে যাবে, তিনিই সিদ্ধান্ত নেবেন কী পরিবর্তন হবে। পরামর্শ নিজে থেকে পাঠ্যসামগ্রী বদলায় না।',
  university: 'বিশ্ববিদ্যালয়',
  program: 'প্রোগ্রাম',
  year: 'শিক্ষাবর্ষ',
  subject: 'বিষয়',
  book: 'বই',
  section: 'অংশ',
  resource: 'পাঠ্যসামগ্রী',
  choose: 'বেছে নিন…',
  wholeBook: 'পুরো বই',
  anyResource: 'নির্দিষ্ট কোনো সামগ্রী নয়',
  message: 'আপনার পরামর্শ',
  messageHint: 'ভুলটি কী, কী বাদ পড়েছে, বা কীভাবে আরও ভালো করা যায় তা লিখুন।',
  contact: 'আপনার নাম বা ই-মেইল (ঐচ্ছিক)',
  contactHint: 'শুধু যদি আপনি চান আমরা আপনার সঙ্গে যোগাযোগ করতে পারি।',
  send: 'পরামর্শ পাঠান',
  sending: 'অনুগ্রহ করে অপেক্ষা করুন…',
  thanks: 'ধন্যবাদ। আপনার পরামর্শ পাওয়া গেছে।',
  thanksNote: 'মালিক এটি পড়বেন। পর্যালোচনার পরেই পাঠ্যসামগ্রী বদলানো হয়।',
  another: 'আরেকটি পরামর্শ পাঠান',
  back: 'হোমে ফিরে যান',
  noBooks: 'এই নির্বাচনের জন্য এখনও কোনো বই নেই।',
  notConnected: 'এই প্রিভিউতে এখনও পরামর্শ পাঠানো যাচ্ছে না।',
  loadError: 'বিকল্পগুলো লোড করা যায়নি। আবার চেষ্টা করুন।',
  needBook: 'আপনার পরামর্শ কোন বই সম্পর্কে তা বেছে নিন।',
  tooShort: 'কমপক্ষে ৫টি অক্ষর লিখুন।',
  sendError: 'আপনার পরামর্শ পাঠানো যায়নি। আবার চেষ্টা করুন।',
  tooMany: 'আপনি ইতিমধ্যে কয়েকটি পরামর্শ পাঠিয়েছেন। কয়েক মিনিট পরে আবার চেষ্টা করুন।',
};

export const SUGGEST_TEXT: Record<SupportedLanguage, SuggestStrings> = { en, bn };

export const SUGGEST_KINDS = [
  'ORIGINAL_TEXT',
  'BANGLA_EXPLANATION',
  'SUMMARY',
  'CRITICAL_ANALYSIS',
  'QUOTATION',
  'QUESTION_ANSWER',
  'VOCABULARY',
  'CENTRAL_IDEA',
] as const;

export const KIND_NAMES: Record<SupportedLanguage, Record<string, string>> = {
  en: {
    ORIGINAL_TEXT: 'Original Text',
    BANGLA_EXPLANATION: 'Bangla Explanation',
    SUMMARY: 'Summary',
    CRITICAL_ANALYSIS: 'Critical Analysis',
    QUOTATION: 'Important Quotations',
    QUESTION_ANSWER: 'Questions & Answers',
    VOCABULARY: 'Vocabulary',
    CENTRAL_IDEA: 'Central Idea',
  },
  bn: {
    ORIGINAL_TEXT: 'মূল পাঠ',
    BANGLA_EXPLANATION: 'বাংলা ব্যাখ্যা',
    SUMMARY: 'সারসংক্ষেপ',
    CRITICAL_ANALYSIS: 'সমালোচনামূলক বিশ্লেষণ',
    QUOTATION: 'গুরুত্বপূর্ণ উদ্ধৃতি',
    QUESTION_ANSWER: 'প্রশ্ন ও উত্তর',
    VOCABULARY: 'শব্দভান্ডার',
    CENTRAL_IDEA: 'মূল ভাবনা',
  },
};
