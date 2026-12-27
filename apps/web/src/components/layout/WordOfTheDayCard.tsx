'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { WORD_TEXT } from '../../lib/wordText';
import { studyResourceHref } from '../../lib/routes';
import { getWordOfTheDay } from '../../lib/studyApi';
import { titleFor } from '../../types/academic';
import type { WordOfTheDay } from '../../types/study';
import { useLanguage } from '../providers/AppProviders';

/** One vocabulary entry a day, for everybody; shows nothing until a word has been published. */
export function WordOfTheDayCard() {
  const { language } = useLanguage();
  const t = WORD_TEXT[language];
  const bn = language === 'bn';
  const [word, setWord] = useState<WordOfTheDay | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const found = await getWordOfTheDay();
        if (!cancelled) setWord(found);
      } catch {
        // the card is a convenience: without it the page works as before
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!word) return null;
  return (
    <section className="word-card" aria-labelledby="word-title">
      <h2 id="word-title">{t.title}</h2>
      <p className="word-main">
        <strong lang="en">{word.word}</strong>
        {word.meaningBn ? (
          <span lang="bn" className="word-bn">
            {word.meaningBn}
          </span>
        ) : null}
      </p>
      {word.noteEn ? (
        <p className="muted word-note" lang="en">
          {word.noteEn}
        </p>
      ) : null}
      <p className="muted word-from">
        {t.from}{' '}
        <strong>{titleFor({ titleEn: word.bookTitleEn, titleBn: word.bookTitleBn }, bn)}</strong>
        {' · '}
        <Link href={studyResourceHref(word.bookId, 'vocabulary')}>{t.more} →</Link>
      </p>
    </section>
  );
}
