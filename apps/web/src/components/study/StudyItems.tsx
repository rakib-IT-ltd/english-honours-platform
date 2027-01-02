'use client';

import type { ReactNode } from 'react';
import type { SupportedLanguage } from '@ehp/shared-types';
import { withImageBase } from '../../lib/richText';
import { SHARE_TEXT, questionShareText } from '../../lib/shareText';
import { STUDY_TEXT } from '../../lib/studyText';
import {
  QUESTION_TYPES,
  versionOf,
  type LanguageVersion,
  type StudyItem,
  type StudyKind,
} from '../../types/study';
import { useContentLanguage } from '../providers/AppProviders';
import { LanguageSwitch } from './LanguageSwitch';
import { ShareButton } from './ShareButton';

function Paragraphs({
  text,
  html,
  lang,
}: {
  text: string;
  html?: string | null;
  lang: 'en' | 'bn';
}) {
  // Formatted text was cleaned by the server before it reached us (and again on the way out).
  if (html) {
    return (
      <div
        lang={lang}
        className={`rich-text${lang === 'bn' ? ' study-bn' : ''}`}
        dangerouslySetInnerHTML={{ __html: withImageBase(html) }}
      />
    );
  }
  return (
    <>
      {text
        .split(/\n{2,}/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
        .map((paragraph, index) => {
          // Verse and epigraphs keep their own line breaks and are not justified.
          const classes = [
            lang === 'bn' ? 'study-bn' : '',
            paragraph.includes('\n') ? 'study-verse' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <p key={index} lang={lang} className={classes || undefined}>
              {paragraph}
            </p>
          );
        })}
    </>
  );
}

function Unavailable({
  requested,
  interfaceLanguage,
}: {
  requested: SupportedLanguage;
  interfaceLanguage: SupportedLanguage;
}) {
  const t = STUDY_TEXT[interfaceLanguage];
  return (
    <p className="study-unavailable" role="note">
      {requested === 'bn' ? t.banglaUnavailable : t.englishUnavailable}
    </p>
  );
}

/**
 * One unit with its own language switch. It shows the language the student asked for (this unit's own
 * choice, else the study-material default). When that language is not published it shows the other
 * one with a notice, and never an empty block. The switch appears only when both languages exist.
 */
function Unit({
  item,
  interfaceLanguage,
  className,
  render,
}: {
  item: StudyItem;
  interfaceLanguage: SupportedLanguage;
  className?: string;
  render: (version: LanguageVersion, shown: SupportedLanguage) => ReactNode;
}) {
  const { unitLanguage, setUnitLanguage } = useContentLanguage();
  const requested = unitLanguage(item.id);
  const en = versionOf(item, 'en');
  const bn = versionOf(item, 'bn');
  const shown: SupportedLanguage | null =
    requested === 'bn' ? (bn ? 'bn' : en ? 'en' : null) : en ? 'en' : bn ? 'bn' : null;
  const version = shown === 'bn' ? bn : shown === 'en' ? en : null;
  if (!shown || !version) return null;
  return (
    <div className={className}>
      {en && bn ? (
        <LanguageSwitch
          value={shown}
          onChange={(next) => setUnitLanguage(item.id, next)}
          interfaceLanguage={interfaceLanguage}
        />
      ) : null}
      {render(version, shown)}
      {shown !== requested ? (
        <Unavailable requested={requested} interfaceLanguage={interfaceLanguage} />
      ) : null}
    </div>
  );
}

function Quotation({
  item,
  interfaceLanguage,
}: {
  item: StudyItem;
  interfaceLanguage: SupportedLanguage;
}) {
  const t = STUDY_TEXT[interfaceLanguage];
  const { unitLanguage, setUnitLanguage } = useContentLanguage();
  const en = versionOf(item, 'en');
  const bn = versionOf(item, 'bn');
  // The quotation itself stays in its original language; only its meaning changes language.
  const quote = en?.text ?? bn?.text ?? null;
  if (!quote) return null;
  const requested = unitLanguage(item.id);
  const meanings = { en: en?.note ?? null, bn: bn?.note ?? null };
  const other: SupportedLanguage = requested === 'bn' ? 'en' : 'bn';
  const shown: SupportedLanguage | null = meanings[requested]
    ? requested
    : meanings[other]
      ? other
      : null;
  return (
    <figure className="study-quote">
      <blockquote lang="en">{quote}</blockquote>
      {meanings.en && meanings.bn ? (
        <LanguageSwitch
          value={shown ?? requested}
          onChange={(next) => setUnitLanguage(item.id, next)}
          interfaceLanguage={interfaceLanguage}
        />
      ) : null}
      {shown ? (
        <figcaption>
          <b>{t.meaning}: </b>
          <span lang={shown}>{meanings[shown]}</span>
        </figcaption>
      ) : null}
      {shown && shown !== requested ? (
        <Unavailable requested={requested} interfaceLanguage={interfaceLanguage} />
      ) : null}
    </figure>
  );
}

function QuestionAnswer({
  item,
  interfaceLanguage,
}: {
  item: StudyItem;
  interfaceLanguage: SupportedLanguage;
}) {
  const t = STUDY_TEXT[interfaceLanguage];
  const { unitLanguage, setUnitLanguage } = useContentLanguage();
  const en = versionOf(item, 'en');
  const bn = versionOf(item, 'bn');
  const requested = unitLanguage(item.id);
  const first = requested === 'bn' ? bn : en;
  const second = requested === 'bn' ? en : bn;
  const firstLang: SupportedLanguage = requested;
  const secondLang: SupportedLanguage = requested === 'bn' ? 'en' : 'bn';
  const question = first?.text ?? second?.text ?? null;
  if (!question) return null;
  const questionLang = first?.text ? firstLang : secondLang;
  const answer = first?.note ?? second?.note ?? null;
  const answerLang = first?.note ? firstLang : secondLang;
  const fellBack = questionLang !== requested || (answer !== null && answerLang !== requested);
  return (
    <details className="study-qa">
      <summary>
        <b>{t.question}: </b>
        <span lang={questionLang}>{question}</span>
      </summary>
      {en && bn ? (
        <LanguageSwitch
          value={requested}
          onChange={(next) => setUnitLanguage(item.id, next)}
          interfaceLanguage={interfaceLanguage}
        />
      ) : null}
      {answer ? (
        <p>
          <b>{t.answer}: </b>
          <span lang={answerLang}>{answer}</span>
        </p>
      ) : (
        <p className="muted">{t.answerNotAdded}</p>
      )}
      {fellBack ? (
        <Unavailable requested={requested} interfaceLanguage={interfaceLanguage} />
      ) : null}
      <ShareButton
        title={question}
        text={questionShareText(question, answer, SHARE_TEXT[interfaceLanguage].signature)}
        language={interfaceLanguage}
      />
    </details>
  );
}

/**
 * The original text of one section. In guided reading it carries one switch for the whole block:
 * Bangla shows the section's linked Bangla explanation, labelled as an explanation and not a
 * translation. The English original stays the authoritative text.
 */
function OriginalText({
  items,
  interfaceLanguage,
  switchKey,
  banglaExplanation,
}: {
  items: StudyItem[];
  interfaceLanguage: SupportedLanguage;
  switchKey: string | null;
  banglaExplanation: StudyItem[];
}) {
  const t = STUDY_TEXT[interfaceLanguage];
  const { unitLanguage, setUnitLanguage } = useContentLanguage();
  const explanation = banglaExplanation.filter((item) => versionOf(item, 'bn')?.text);
  const requested: SupportedLanguage = switchKey ? unitLanguage(switchKey) : 'en';
  const showExplanation = switchKey !== null && requested === 'bn' && explanation.length > 0;
  const missing = switchKey !== null && requested === 'bn' && explanation.length === 0;
  return (
    <div className="study-prose study-original">
      {switchKey !== null && explanation.length > 0 ? (
        <LanguageSwitch
          value={showExplanation ? 'bn' : 'en'}
          onChange={(next) => setUnitLanguage(switchKey, next)}
          interfaceLanguage={interfaceLanguage}
        />
      ) : null}
      {showExplanation ? (
        <>
          <p className="study-label">{t.banglaExplanationLabel}</p>
          {explanation.map((item) => (
            <Paragraphs
              key={item.id}
              text={versionOf(item, 'bn')?.text ?? ''}
              html={versionOf(item, 'bn')?.html}
              lang="bn"
            />
          ))}
        </>
      ) : (
        items.map((item) => {
          const version = versionOf(item, 'en');
          return version?.text ? (
            <Paragraphs key={item.id} text={version.text} html={version.html} lang="en" />
          ) : null;
        })
      )}
      {missing ? <Unavailable requested="bn" interfaceLanguage={interfaceLanguage} /> : null}
    </div>
  );
}

/**
 * Renders the items of one kind. `language` is the interface language (labels); which language each
 * unit of study material shows is a separate setting (see useContentLanguage). For the original text,
 * pass `sectionId` and the section's Bangla explanation items to offer the section-level switch.
 */
export function StudyItems({
  kind,
  items,
  language,
  sectionId,
  banglaExplanation = [],
}: {
  kind: StudyKind;
  items: StudyItem[];
  language: SupportedLanguage;
  sectionId?: string;
  banglaExplanation?: StudyItem[];
}) {
  const t = STUDY_TEXT[language];
  if (items.length === 0) return <p className="muted">{t.noMaterial}</p>;

  if (kind === 'ORIGINAL_TEXT') {
    return (
      <OriginalText
        items={items}
        interfaceLanguage={language}
        switchKey={sectionId ? `original:${sectionId}` : null}
        banglaExplanation={banglaExplanation}
      />
    );
  }

  if (kind === 'BANGLA_EXPLANATION') {
    return (
      <div className="study-prose">
        {items.map((item) => {
          const version = versionOf(item, 'bn');
          return version?.text ? (
            <Paragraphs key={item.id} text={version.text} html={version.html} lang="bn" />
          ) : null;
        })}
      </div>
    );
  }

  if (kind === 'VOCABULARY') {
    // A vocabulary entry is already bilingual: the word, its Bangla meaning and its English meaning.
    return (
      <ul className="study-vocab">
        {items.map((item) => {
          const word = versionOf(item, 'en');
          const meaning = versionOf(item, 'bn');
          return (
            <li key={item.id}>
              <strong lang="en">{word?.text}</strong>
              {meaning?.text ? (
                <span lang="bn" className="study-bn">
                  {meaning.text}
                </span>
              ) : null}
              {word?.note ? <small lang="en">{word.note}</small> : null}
              {word?.example ? (
                <small lang="en" className="study-vocab-example">
                  <em>{word.example}</em>
                </small>
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  }

  if (kind === 'QUOTATION') {
    return (
      <div className="study-list">
        {items.map((item) => (
          <Quotation key={item.id} item={item} interfaceLanguage={language} />
        ))}
      </div>
    );
  }

  if (kind === 'QUESTION_ANSWER') {
    // Three groups: brief, short and broad questions; questions not sorted yet come last.
    const t = STUDY_TEXT[language];
    const groups: { key: 'BRIEF' | 'SHORT' | 'BROAD' | 'OTHER'; rows: StudyItem[] }[] = [
      ...QUESTION_TYPES.map((type) => ({
        key: type,
        rows: items.filter((item) => item.questionType === type),
      })),
      { key: 'OTHER' as const, rows: items.filter((item) => !item.questionType) },
    ].filter((group) => group.rows.length > 0);
    return (
      <div className="study-question-groups">
        {groups.map((group) => (
          <section key={group.key} className="study-question-group">
            {/* a book that has no sorted questions keeps its old look: no headings */}
            {groups.length === 1 && group.key === 'OTHER' ? null : (
              <h3 className="study-h3">{t.questionGroups[group.key]}</h3>
            )}
            <div className="study-list">
              {group.rows.map((item) => (
                <QuestionAnswer key={item.id} item={item} interfaceLanguage={language} />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  if (kind === 'NOTES') {
    // A Studio section: one formatted text, English or Bangla, with the usual language switch.
    return (
      <div className="study-prose">
        {items.map((item) => (
          <Unit
            key={item.id}
            item={item}
            interfaceLanguage={language}
            render={(version, shown) =>
              version.text ? (
                <Paragraphs text={version.text} html={version.html} lang={shown} />
              ) : null
            }
          />
        ))}
      </div>
    );
  }

  // SUMMARY, CRITICAL_ANALYSIS, CENTRAL_IDEA: one language at a time, each unit with its own switch.
  const asList = kind === 'CENTRAL_IDEA';
  return (
    <div className={asList ? 'study-ideas' : 'study-list'}>
      {items.map((item) => (
        <Unit
          key={item.id}
          item={item}
          interfaceLanguage={language}
          className={asList ? 'study-idea' : 'study-prose'}
          render={(version, shown) =>
            version.text ? (
              <Paragraphs text={version.text} html={version.html} lang={shown} />
            ) : null
          }
        />
      ))}
    </div>
  );
}
