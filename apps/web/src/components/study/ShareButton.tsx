'use client';

import { useState } from 'react';
import type { SupportedLanguage } from '@ehp/shared-types';
import { SHARE_TEXT } from '../../lib/shareText';

/**
 * Shares a message and the link of the page it is on. A phone opens its own share sheet (WhatsApp,
 * Messenger, ...); where there is none, the message is copied so it can be pasted anywhere.
 */
export function ShareButton({
  title,
  text,
  language,
}: {
  title: string;
  text: string;
  language: SupportedLanguage;
}) {
  const t = SHARE_TEXT[language];
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    const url = window.location.href.split('#')[0] ?? window.location.href;
    setNote(null);
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setNote(t.copied);
    } catch (error) {
      // closing the share sheet is not an error
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setNote(t.failed);
    }
  }

  return (
    <span className="share-wrap">
      <button type="button" className="share-button" onClick={() => void share()}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v14"
          />
        </svg>
        {t.button}
      </button>
      {note ? (
        <span role="status" className="muted share-note">
          {note}
        </span>
      ) : null}
    </span>
  );
}
