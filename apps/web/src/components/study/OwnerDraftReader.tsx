'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { getSection } from '../../lib/adminApi';
import { studyHref } from '../../lib/routes';
import { STUDY_TEXT } from '../../lib/studyText';
import { CENTRAL_IDEA_COLOUR, RESOURCES, type StudyKind } from '../../types/study';
import { useLanguage } from '../providers/AppProviders';
import { OwnerEditPanel } from './OwnerEditPanel';
import { StudyFrame } from './StudyFrame';

const TABS: { kind: StudyKind; name: (language: 'en' | 'bn') => string }[] = [
  ...RESOURCES.filter((resource) => resource.kind !== 'NOTES').map((resource) => ({
    kind: resource.kind as StudyKind,
    name: (language: 'en' | 'bn') => STUDY_TEXT[language].resourceNames[resource.kind] ?? '',
  })),
  { kind: 'CENTRAL_IDEA', name: (language) => STUDY_TEXT[language].centralIdeas },
];

/**
 * A section that students cannot see yet (not published), opened by the Owner to write its material.
 * It uses the same editor as the published pages, and says plainly that it is private.
 */
export function OwnerDraftReader({ bookId, sectionId }: { bookId: string; sectionId: string }) {
  const { language } = useLanguage();
  const t = STUDY_TEXT[language];
  const [kind, setKind] = useState<StudyKind>(TABS[0]?.kind ?? 'ORIGINAL_TEXT');
  const [round, setRound] = useState(0);
  const { state } = useAdminLoad(`owner-draft:${sectionId}`, () => getSection(sectionId));

  const header =
    state.status === 'ok' ? (
      <div className="study-book">
        <div>
          <p className="study-crumb">
            <Link href={studyHref(bookId)}>{t.studyCentre}</Link>
          </p>
          <h1>{state.data.titleEn}</h1>
          <p>
            {t.sectionWord} {state.data.sequence}
          </p>
        </div>
      </div>
    ) : null;

  return (
    <StudyFrame bookId={bookId} sectionId={sectionId} active="reading" header={header}>
      <p className="notice" role="status">
        This section is not published, so only you can see it. Students see it after it is published
        in Books and sections.
      </p>
      {state.status === 'error' ? (
        <p role="alert" className="admin-error">
          {state.error.message}
        </p>
      ) : null}
      {state.status === 'ok' ? (
        <>
          <div className="study-chips" role="tablist" aria-label={t.studyResources}>
            {TABS.map((tab) => {
              const style =
                tab.kind === 'CENTRAL_IDEA'
                  ? {
                      background: CENTRAL_IDEA_COLOUR.background,
                      color: CENTRAL_IDEA_COLOUR.accent,
                    }
                  : (() => {
                      const resource = RESOURCES.find((entry) => entry.kind === tab.kind);
                      return { background: resource?.background, color: resource?.accent };
                    })();
              return (
                <button
                  key={tab.kind}
                  type="button"
                  role="tab"
                  aria-selected={tab.kind === kind}
                  className="study-chip"
                  style={style}
                  onClick={() => setKind(tab.kind)}
                >
                  {tab.name(language)}
                </button>
              );
            })}
          </div>
          <section className="study-panel">
            <OwnerEditPanel
              key={`${kind}:${round}`}
              sectionId={sectionId}
              kind={kind}
              onClose={() => setRound((value) => value + 1)}
              onPublished={() => setRound((value) => value + 1)}
            />
          </section>
        </>
      ) : state.status === 'error' ? null : (
        <p role="status">Loading…</p>
      )}
    </StudyFrame>
  );
}
