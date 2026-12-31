'use client';

import type { ReactNode } from 'react';
import { BackLink } from '../ui/BackLink';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { useLanguage } from '../providers/AppProviders';

/** Header + footer around a page. Sets the language on the wrapper for screen readers. */
export function PageShell({
  children,
  back,
  barContent,
}: {
  children: ReactNode;
  /** Where the page's back button goes (omit on the home page). */
  back?: { href: string; label: string };
  /** Shown on the same line as the back button (for example the path to this page). */
  barContent?: ReactNode;
}) {
  const { language } = useLanguage();
  return (
    <div lang={language} id="top">
      {/* A page whose back button already leads home has no second "Home" in the header. */}
      <SiteHeader showHome={back?.href !== '/'} />
      {back ? (
        <div className="back-bar">
          <BackLink href={back.href}>{back.label}</BackLink>
          {barContent}
        </div>
      ) : null}
      {children}
      <SiteFooter />
    </div>
  );
}
