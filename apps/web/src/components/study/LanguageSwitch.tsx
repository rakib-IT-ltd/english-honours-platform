'use client';

import type { SupportedLanguage } from '@ehp/shared-types';
import { STUDY_TEXT } from '../../lib/studyText';

/** A small EN | বাং switch for one part of the study material. It changes only that part. */
export function LanguageSwitch({
  value,
  onChange,
  interfaceLanguage,
}: {
  value: SupportedLanguage;
  onChange: (next: SupportedLanguage) => void;
  interfaceLanguage: SupportedLanguage;
}) {
  const t = STUDY_TEXT[interfaceLanguage];
  return (
    <div className="lang-switch" role="group" aria-label={t.partLanguage}>
      <button
        type="button"
        lang="en"
        aria-pressed={value === 'en'}
        aria-label={t.switchToEnglish}
        onClick={() => onChange('en')}
      >
        EN
      </button>
      <button
        type="button"
        lang="bn"
        aria-pressed={value === 'bn'}
        aria-label={t.switchToBangla}
        onClick={() => onChange('bn')}
      >
        বাং
      </button>
    </div>
  );
}
