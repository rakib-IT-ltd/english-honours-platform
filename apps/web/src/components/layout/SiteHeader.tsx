'use client';

import Link from 'next/link';
import { useState } from 'react';
import { STRINGS } from '../../lib/i18n';
import { SEARCH_TEXT } from '../../lib/searchText';
import { SUGGEST_TEXT } from '../../lib/suggestText';
import { useAuth, useLanguage } from '../providers/AppProviders';
import { ProfileAvatar } from '../auth/ProfileAvatar';
import { BrandMark } from './BrandMark';
import { BulbIcon, SearchIcon, UserIcon } from './HomeIcons';

/** "Master English" with the second word in gold, as in the logo line. */
export function BrandName({ text }: { text: string }) {
  const [first, ...rest] = text.trim().split(/\s+/);
  return (
    <span className="brand-name">
      {first}
      {rest.length > 0 ? <span className="brand-accent"> {rest.join(' ')}</span> : null}
    </span>
  );
}

export function SiteHeader({ showHome = true }: { showHome?: boolean }) {
  const { language, toggleLanguage } = useLanguage();
  const { status, user, me, signOut } = useAuth();
  const t = STRINGS[language];
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className={open ? 'header-inner is-open' : 'header-inner'}>
        <Link className="brand" href="/">
          <BrandMark />
          <BrandName text={t.brand} />
        </Link>

        <button
          type="button"
          className="menu-button"
          aria-expanded={open}
          aria-controls="site-menu"
          aria-label={t.menu}
          onClick={() => setOpen((value) => !value)}
        >
          <span aria-hidden="true" />
        </button>

        <nav
          aria-label="Site"
          id="site-menu"
          className="main-nav"
          onClick={(event) => {
            // A tap on a link closes the phone menu (About, Help and Contact stay on the same page).
            if ((event.target as HTMLElement).closest('a')) setOpen(false);
          }}
        >
          {showHome ? (
            <Link href="/" aria-current="page">
              {t.navHome}
            </Link>
          ) : null}
          <Link href="/#why">{t.navAbout}</Link>
          <Link href="/#next">{t.navHelp}</Link>
          <Link href="/#contact">{t.navContact}</Link>
          <Link className="nav-suggest" href="/suggest">
            <BulbIcon />
            {SUGGEST_TEXT[language].link}
          </Link>
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="pill-button"
            lang={language === 'en' ? 'bn' : 'en'}
            onClick={toggleLanguage}
          >
            {t.languageSwitch}
          </button>

          <Link className="icon-button" href="/search" aria-label={SEARCH_TEXT[language].link}>
            <SearchIcon />
            <span className="menu-label">{SEARCH_TEXT[language].link}</span>
          </Link>
          <span className="header-divider" aria-hidden="true" />

          {status === 'signedIn' ? (
            <>
              {me?.role === 'OWNER' ? (
                <Link className="pill-button" href="/admin">
                  Admin
                </Link>
              ) : null}
              <button type="button" className="pill-button" onClick={() => void signOut()}>
                {t.signOut}
              </button>
              <Link
                className="avatar-button"
                href="/profile"
                title={user?.email ?? undefined}
                aria-label={t.myProfile}
              >
                {me?.hasPhoto ? <ProfileAvatar me={me} size={42} /> : <UserIcon />}
                <span className="menu-label">{t.myProfile}</span>
              </Link>
            </>
          ) : status === 'signedOut' ? (
            <Link className="avatar-button" href="/login" aria-label={t.signIn}>
              <UserIcon />
              <span className="menu-label">{t.signIn}</span>
            </Link>
          ) : (
            <button
              type="button"
              className="avatar-button"
              disabled
              title={status === 'disabled' ? t.authNotConfigured : t.working}
              aria-label={`${t.signIn} (${status === 'disabled' ? t.comingSoon : t.working})`}
            >
              <UserIcon />
              <span className="menu-label">{t.signIn}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
