'use client';

import { useEffect, useState } from 'react';
import { WORD_TEXT } from '../../lib/wordText';
import { getWordOfTheDay } from '../../lib/studyApi';
import type { WordOfTheDay } from '../../types/study';
import { useLanguage } from '../providers/AppProviders';

/** One vocabulary entry a day, for everybody; shows nothing until a word has been published. */
export function WordOfTheDayCard() {
  const { language } = useLanguage();
  const t = WORD_TEXT[language];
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
        <p className="word-note" lang="en">
          {word.noteEn}
        </p>
      ) : null}
      {word.exampleEn ? (
        <p className="word-example" lang="en">
          {word.exampleEn}
        </p>
      ) : null}
    </section>
  );
}
