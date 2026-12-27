'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getApiBaseUrl } from '../../lib/api';
import { getIdToken } from '../../lib/auth/authClient';
import { CONTINUE_TEXT } from '../../lib/continueText';
import { studyReadHref } from '../../lib/routes';
import { getContinueReading } from '../../lib/studyApi';
import { titleFor } from '../../types/academic';
import type { ContinueReading } from '../../types/study';
import { useAuth, useLanguage } from '../providers/AppProviders';

/** For a signed-in student who has opened something: a card that goes straight back to it. */
export function ContinueCard() {
  const { language } = useLanguage();
  const { status } = useAuth();
  const t = CONTINUE_TEXT[language];
  const bn = language === 'bn';
  const [current, setCurrent] = useState<ContinueReading | null>(null);
  const canLoad = status === 'signedIn' && Boolean(getApiBaseUrl());

  useEffect(() => {
    if (!canLoad) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await getIdToken();
        if (!token) return;
        const found = await getContinueReading(token);
        if (!cancelled) setCurrent(found);
      } catch {
        // the card is a convenience: without it the page works as before
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canLoad]);

  if (!canLoad || !current) return null;
  const percent = current.totalSections
    ? Math.round((current.completedSections / current.totalSections) * 100)
    : 0;
  return (
    <section className="continue-card" aria-labelledby="continue-title">
      <div className="continue-text">
        <h2 id="continue-title">{t.title}</h2>
        <p className="continue-where">
          <strong>
            {titleFor({ titleEn: current.bookTitleEn, titleBn: current.bookTitleBn }, bn)}
          </strong>
          {' · '}
          {titleFor({ titleEn: current.sectionTitleEn, titleBn: current.sectionTitleBn }, bn)}
        </p>
        <p className="muted continue-progress">
          {current.allDone
            ? t.finished
            : t.progress(current.completedSections, current.totalSections)}
        </p>
        <div
          className="continue-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
      </div>
      <Link className="primary-button" href={studyReadHref(current.bookId, current.sectionId)}>
        {current.allDone ? t.review : t.button} →
      </Link>
    </section>
  );
}
