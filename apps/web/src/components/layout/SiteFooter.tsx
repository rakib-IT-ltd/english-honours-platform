'use client';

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
          <BrandMark size={40} />
          <span>
            <BrandName text={t.brand} />
            <span className="brand-tagline">{t.tagline}</span>
          </span>
        </div>
      </div>
      <p className="footer-note">{t.footerVerification}</p>
      <p className="footer-copy">{t.copyright}</p>
    </footer>
  );
}
