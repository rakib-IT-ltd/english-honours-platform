'use client';

import Link from 'next/link';
import { STRINGS } from '../../lib/i18n';
import { useLanguage } from '../providers/AppProviders';
import { BrandMark } from './BrandMark';
import { BrandName } from './SiteHeader';

export function SiteFooter() {
  const { language } = useLanguage();
  const t = STRINGS[language];
  return (
    <footer className="site-footer" id="contact">
      <div className="footer-inner">
        <div className="brand">
          <BrandMark size={56} />
          <span>
            <BrandName text={t.brand} />
            <span className="brand-tagline">{t.tagline}</span>
          </span>
        </div>
        <nav aria-label="Footer" className="footer-nav">
          <Link href="/#why">{t.aboutUs}</Link>
          <Link href="/#contact">{t.navContact}</Link>
          <Link href="/writers" lang="en">
            Writers
          </Link>
          {/* The policy pages are not written yet: shown as plain text, not as links. */}
          <span className="footer-soon" title={t.comingSoon}>
            {t.privacy}
          </span>
          <span className="footer-soon" title={t.comingSoon}>
            {t.terms}
          </span>
        </nav>
      </div>
      <p className="footer-note">{t.footerVerification}</p>
      <p className="footer-copy">{t.copyright}</p>
    </footer>
  );
}
