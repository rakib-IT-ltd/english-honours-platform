import type { SupportedLanguage } from '@ehp/shared-types';

/** Wording of the Share button. (Bangla: to review.) */
export interface ShareStrings {
  button: string;
  copied: string;
  failed: string;
  signature: string;
}

export const SHARE_TEXT: Record<SupportedLanguage, ShareStrings> = {
  en: {
    button: 'Share',
    copied: 'Copied. You can paste it in a message.',
    failed: 'Could not share. Please try again.',
    signature: 'Master English',
  },
  bn: {
    // to review (Bangla wording)
    button: 'শেয়ার করুন',
    copied: 'কপি হয়েছে। মেসেজে পেস্ট করতে পারেন।',
    failed: 'শেয়ার করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
    signature: 'Master English',
  },
};

/** Longest answer put into a shared message; longer ones are cut and the link has the rest. */
export const MAX_SHARED_ANSWER = 600;

/** The message for a question: the question, the answer (cut if long), then the app name. */
export function questionShareText(
  question: string,
  answer: string | null,
  signature: string,
): string {
  const parts = [question.trim()];
  if (answer && answer.trim()) {
    const flat = answer.trim();
    parts.push(
      flat.length > MAX_SHARED_ANSWER ? `${flat.slice(0, MAX_SHARED_ANSWER).trimEnd()}…` : flat,
    );
  }
  parts.push(`— ${signature}`);
  return parts.join('\n\n');
}
