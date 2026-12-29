'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { syllabusHref } from '../../lib/routes';
import { STRINGS } from '../../lib/i18n';
import { AcademicSelector } from '../academic/AcademicSelector';
import { useAuth, useLanguage } from '../providers/AppProviders';
import { ContinueCard } from './ContinueCard';
import { WordOfTheDayCard } from './WordOfTheDayCard';
import { HomeWriters } from './HomeWriters';
import { BookIcon, CapIcon, LinkIcon, PencilIcon, PlayIcon, StarIcon } from './HomeIcons';
import { PageShell } from './PageShell';

type Track = 'HONOURS' | 'MASTERS';
const LEVEL_ICONS = { ssc: CapIcon, hsc: BookIcon, honours: CapIcon, masters: PencilIcon };
const FEATURE_ICONS = [BookIcon, PlayIcon, StarIcon, LinkIcon];

export function HomeView() {
  const { language } = useLanguage();
  const { status, user, me } = useAuth();
  const router = useRouter();
  const t = STRINGS[language];
  const profile = me?.profile ?? null;
  const [track, setTrack] = useState<Track | null>(null);

  const selector = (
    <div className="home-selector" id="choose">
      {/* Remount when the track changes or the saved identity arrives. */}
      <AcademicSelector
        key={
          track
            ? track
            : profile
              ? `${profile.universityId}/${profile.academicProgramId}/${profile.academicLevelId}`
              : 'none'
        }
        language={language}
        onLevelChosen={(selection) => router.push(syllabusHref(selection))}
        {...(track ? { track } : {})}
        {...(!track && profile
          ? {
              initial: {
                universityId: profile.universityId,
                programId: profile.academicProgramId,
                levelId: profile.academicLevelId,
              },
            }
          : {})}
      />
    </div>
  );

  return (
    <PageShell>
      <main>
        <section className="home-hero">
          <div className="home-hero-inner">
            <div className="home-hero-copy">
              <h1>
                <span className="hero-line-1">{t.homeLine1}</span>
                <span className="hero-line-2">{t.homeLine2}</span>
              </h1>
              <p className="hero-sub">{t.homeSub}</p>
              <span className="hero-bar" aria-hidden="true" />
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="home-hero-art" src="/hero-books.jpg" alt="" aria-hidden="true" />
        </section>

        {status === 'signedIn' ? (
          <p className="signed-in-note" role="status">
            {t.welcomeBack} <strong>{me?.displayName ?? user?.displayName ?? user?.email}</strong>.{' '}
            {profile ? null : `${t.completeProfile} `}
            <Link href="/profile">{profile ? t.editProfile : t.myProfile}</Link>
          </p>
        ) : null}

        <ContinueCard />
        <WordOfTheDayCard />

        <section className="home-levels" id="levels" aria-labelledby="levels-title">
          <h2 id="levels-title" className="home-heading rule">
            {t.levelsTitle}
          </h2>
          <ul className="level-grid">
            {t.levelCards.map((card, index) => {
              const Icon = LEVEL_ICONS[card.id];
              const chosen: Track | null =
                card.id === 'honours' ? 'HONOURS' : card.id === 'masters' ? 'MASTERS' : null;
              const soon = chosen === null; // SSC and HSC are added later
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    className={`level-card level-${card.id}`}
                    aria-pressed={chosen !== null && track === chosen}
                    disabled={soon}
                    title={soon ? t.comingSoon : undefined}
                    onClick={() => chosen && setTrack(chosen)}
                  >
                    <span className="level-top">
                      <Icon />
                      <span className="level-number" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                    </span>
                    <span className="level-name">{card.name}</span>
                    <span className="level-sub">{card.sub}</span>
                    <span className="level-foot">
                      {soon ? <span className="level-soon">{t.comingSoon}</span> : <span />}
                      <span className="level-arrow" aria-hidden="true">
                        ›
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {track ? selector : null}

        <HomeWriters />

        <ul className="home-features">
          {t.featureItems.map((item, index) => {
            const Icon = FEATURE_ICONS[index] ?? BookIcon;
            const inner = (
              <>
                <Icon />
                <strong>{item.title}</strong>
                <span>{item.sub}</span>
              </>
            );
            return (
              <li key={item.title}>
                {index === 0 ? (
                  <a href="#levels" className="home-feature">
                    {inner}
                  </a>
                ) : (
                  <span className="home-feature" title={t.comingSoon}>
                    {inner}
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        {/* A saved course stays reachable, but below the design's own order of sections. */}
        {!track && profile ? selector : null}

        <section className="next" id="next" aria-labelledby="next-title">
          <div className="next-inner">
            <div>
              <h2 id="next-title">{t.nextTitle}</h2>
              <p>{t.nextText}</p>
            </div>
            <p className="next-note">{t.nextNote}</p>
          </div>
        </section>

        <section className="why" id="why" aria-labelledby="why-title">
          <h2 id="why-title">{t.whyTitle}</h2>
          <ul className="why-grid">
            {t.whyItems.map((item) => (
              <li key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
                {item.soon ? <span className="soon">{t.comingSoon}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </PageShell>
  );
}
