'use client';

import { useState } from 'react';
import { htmlIsEmpty, withImageBase } from '../../lib/richText';
import type { Lang } from '../../types/admin';
import type { StudioSection } from '../../types/studio';

/** The whole book as students will meet it: sections in the saved order, English or Bangla. */
export function StudioPreview({
  sections,
  htmlOf,
  onBack,
}: {
  sections: StudioSection[];
  htmlOf: (section: StudioSection, language: Lang) => string;
  onBack: () => void;
}) {
  const [language, setLanguage] = useState<Lang>('en');
  return (
    <section className="studio-preview" aria-label="Preview">
      <div className="admin-actions">
        <button type="button" className="admin-button" onClick={onBack}>
          ← Back to editing
        </button>
        <div className="admin-tabs" role="tablist" aria-label="Preview language">
          {(['en', 'bn'] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={language === item}
              className={language === item ? 'is-active' : undefined}
              onClick={() => setLanguage(item)}
            >
              {item === 'en' ? 'English' : 'বাংলা (Bangla)'}
            </button>
          ))}
        </div>
      </div>
      <p className="admin-note">
        This is how the text will look to students. Sections with no text in this language are not
        shown to them.
      </p>
      {sections.length === 0 ? <p>There are no sections yet.</p> : null}
      {sections.map((section) => {
        const html = htmlOf(section, language);
        const empty = htmlIsEmpty(html);
        const title = language === 'bn' && section.titleBn ? section.titleBn : section.titleEn;
        return (
          <article key={section.id} className="studio-preview-section">
            <h3 lang={language}>{title}</h3>
            {empty ? (
              <p className="admin-note">Nothing written here yet, so students will not see it.</p>
            ) : (
              <div
                className="rich-text"
                lang={language}
                dangerouslySetInnerHTML={{ __html: withImageBase(html) }}
              />
            )}
          </article>
        );
      })}
    </section>
  );
}
